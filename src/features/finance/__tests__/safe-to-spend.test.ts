import { describe, expect, it } from "vitest";
import { formatINR, rupeesToPaise } from "../currency";
import { createInitialDemoLedgerState } from "../data/synthetic-indian-data";
import {
  applyAddTransaction,
  applyPayObligationRemaining,
  applySalaryAndBudgetUpdate,
} from "../engine/ledger-mutations";
import {
  calculateCategoryBreakdown,
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
  deriveFinancialAlerts,
} from "../engine/safe-to-spend";

describe("FinGuard AI — Safe-to-Spend Engine & Mandatory Acceptance Tests", () => {
  it("Test 1: Baseline scenario calculates Safe-to-Spend = ₹20,000 from ₹1,50,000 combined balance", () => {
    const initialState = createInitialDemoLedgerState();
    const result = calculateSafeToSpend(initialState);

    expect(result.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(result.protectedSavingsPaise).toBe(rupeesToPaise(50_000));
    expect(result.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(70_000));
    expect(result.remainingSavingsReservationPaise).toBe(rupeesToPaise(10_000));
    expect(result.uncoveredCreditCommitmentsPaise).toBe(0);
    expect(result.safeToSpendPaise).toBe(rupeesToPaise(20_000));
    expect(result.isShortfall).toBe(false);
    expect(formatINR(result.safeToSpendPaise)).toBe("₹20,000");
    expect(formatINR(result.combinedBankBalancePaise)).toBe("₹1,50,000");
  });

  it("Test 2: Adding a discretionary ₹2,000 UPI payment reduces Safe-to-Spend to ₹18,000", () => {
    const initialState = createInitialDemoLedgerState();
    const afterUpiSpend = applyAddTransaction(initialState, {
      entryType: "discretionary_expense",
      amountRupees: 2_000,
      merchant: "Third Wave Coffee & Dinner",
      description: "Discretionary UPI payment",
      paymentMode: "UPI",
      category: "dining_cafe",
      sourceAccountId: "acc-hdfc-salary",
    });

    const result = calculateSafeToSpend(afterUpiSpend);
    expect(result.combinedBankBalancePaise).toBe(rupeesToPaise(148_000));
    expect(result.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(70_000));
    expect(result.safeToSpendPaise).toBe(rupeesToPaise(18_000));
    expect(formatINR(result.safeToSpendPaise)).toBe("₹18,000");
  });

  it("Test 3: Paying reserved ₹25,000 Home Rent decreases bank balance and unpaid obligations by ₹25,000 while keeping Safe-to-Spend at ₹20,000", () => {
    const initialState = createInitialDemoLedgerState();
    const afterRentPaid = applyPayObligationRemaining(
      initialState,
      "ob-rent",
      "acc-hdfc-salary"
    );

    const result = calculateSafeToSpend(afterRentPaid);
    expect(result.combinedBankBalancePaise).toBe(rupeesToPaise(125_000));
    expect(result.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(45_000));
    expect(result.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Test 4: Transferring ₹5,000 between owned bank accounts leaves Combined Balance and Safe-to-Spend unchanged", () => {
    const initialState = createInitialDemoLedgerState();
    const afterTransfer = applyAddTransaction(initialState, {
      entryType: "internal_transfer",
      amountRupees: 5_000,
      merchant: "Self Transfer HDFC to ICICI",
      description: "Internal bank transfer",
      paymentMode: "INTERNAL_TRANSFER",
      category: "internal_transfer",
      sourceAccountId: "acc-hdfc-salary",
      destinationAccountId: "acc-icici-savings",
    });

    const hdfc = afterTransfer.accounts.find((a) => a.id === "acc-hdfc-salary");
    const icici = afterTransfer.accounts.find(
      (a) => a.id === "acc-icici-savings"
    );
    expect(hdfc?.balancePaise).toBe(rupeesToPaise(95_000));
    expect(icici?.balancePaise).toBe(rupeesToPaise(35_000));

    const result = calculateSafeToSpend(afterTransfer);
    expect(result.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(result.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Test 5: Adding a ₹25,000 discretionary purchase produces a -₹5,000 Safe-to-Spend shortfall and critical warning", () => {
    const initialState = createInitialDemoLedgerState();
    const afterOverspend = applyAddTransaction(initialState, {
      entryType: "discretionary_expense",
      amountRupees: 25_000,
      merchant: "Luxury Headphones Store",
      description: "Impulse purchase",
      paymentMode: "DEBIT_CARD",
      category: "shopping_ecommerce",
      sourceAccountId: "acc-hdfc-salary",
    });

    const result = calculateSafeToSpend(afterOverspend);
    expect(result.safeToSpendPaise).toBe(rupeesToPaise(-5_000));
    expect(result.isShortfall).toBe(true);
    expect(result.shortfallAmountPaise).toBe(rupeesToPaise(5_000));
    expect(result.dailySpendingAllowancePaise).toBe(0);
    expect(formatINR(result.safeToSpendPaise)).toBe("-₹5,000");

    const alerts = deriveFinancialAlerts(afterOverspend, result);
    expect(alerts.some((a) => a.id === "alert-shortfall" && a.severity === "critical")).toBe(
      true
    );
  });

  it("Prevents double-counting credit card limits as cash, reserves new unbilled credit card spends, and avoids double-counting bill settlement", () => {
    const initialState = createInitialDemoLedgerState();
    // Unused credit limit (₹3,45,000 across cards) is never added to Safe-to-Spend
    const initialCalc = calculateSafeToSpend(initialState);
    expect(initialCalc.unusedCreditLimitPaise).toBe(rupeesToPaise(345_000));
    expect(initialCalc.safeToSpendPaise).toBe(rupeesToPaise(20_000));

    // Spend ₹3,000 on credit card: bank balance stays ₹1,50,000, uncovered credit rises to ₹3,000, Safe-to-Spend becomes ₹17,000
    const afterCardSpend = applyAddTransaction(initialState, {
      entryType: "discretionary_expense",
      amountRupees: 3_000,
      merchant: "Swiggy Dineout",
      description: "Dinner on credit card",
      paymentMode: "CREDIT_CARD",
      category: "dining_cafe",
      creditCardId: "cc-hdfc-millennia",
    });
    const afterCardCalc = calculateSafeToSpend(afterCardSpend);
    expect(afterCardCalc.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(afterCardCalc.uncoveredCreditCommitmentsPaise).toBe(
      rupeesToPaise(3_000)
    );
    expect(afterCardCalc.safeToSpendPaise).toBe(rupeesToPaise(17_000));

    // Settle the ₹5,000 reserved credit card statement due: Safe-to-Spend stays ₹17,000 and consumption spend is not double counted
    const beforeTrend = calculateMonthlyCashflowTrend(afterCardSpend).find(
      (m) => m.cycleMonth === "2026-12"
    );
    const afterBillSettlement = applyPayObligationRemaining(
      afterCardSpend,
      "ob-cc-due",
      "acc-hdfc-salary"
    );
    const afterSettlementCalc = calculateSafeToSpend(afterBillSettlement);
    expect(afterSettlementCalc.safeToSpendPaise).toBe(rupeesToPaise(17_000));

    const afterTrend = calculateMonthlyCashflowTrend(afterBillSettlement).find(
      (m) => m.cycleMonth === "2026-12"
    );
    expect(afterTrend?.totalConsumptionPaise).toBe(
      beforeTrend?.totalConsumptionPaise
    );
  });

  it("Treats ATM withdrawals as Cash Wallet transfers when cash tracking is enabled", () => {
    const initialState = createInitialDemoLedgerState();
    const afterAtm = applyAddTransaction(initialState, {
      entryType: "atm_withdrawal",
      amountRupees: 4_000,
      merchant: "SBI ATM Indiranagar",
      description: "Cash withdrawal for local vendors",
      paymentMode: "ATM_WITHDRAWAL",
      category: "cash_withdrawal",
      sourceAccountId: "acc-hdfc-salary",
    });

    const calc = calculateSafeToSpend(afterAtm);
    expect(calc.combinedBankBalancePaise).toBe(rupeesToPaise(146_000));
    expect(calc.cashWalletBalancePaise).toBe(rupeesToPaise(4_000));
    expect(calc.eligibleLiquidBalancePaise).toBe(rupeesToPaise(150_000));
    expect(calc.safeToSpendPaise).toBe(rupeesToPaise(20_000));

    const decCategories = calculateCategoryBreakdown(afterAtm, "2026-12");
    expect(decCategories.some((c) => c.category === "cash_withdrawal")).toBe(false);
  });

  it("Recalculates Safe-to-Spend and daily allowance immediately after salary and budget edits", () => {
    const initialState = createInitialDemoLedgerState();
    const updated = applySalaryAndBudgetUpdate(initialState, {
      monthlyNetSalaryRupees: 125_000,
      salaryCreditDay: 1,
      nextSalaryDateIso: "2026-12-29", // 10 days from 2026-12-19
      protectedSavingsRupees: 55_000, // +₹5,000 protected
      monthlySavingsGoalRupees: 15_000, // +₹5,000 goal
      cashTrackingEnabled: true,
      obligations: initialState.obligations.map((ob) => ({
        id: ob.id,
        title: ob.title,
        allocatedRupees: ob.allocatedPaise / 100,
        paidRupees: ob.paidPaise / 100,
        dueDateIso: ob.dueDateIso,
      })),
    });

    const calc = calculateSafeToSpend(updated);
    expect(calc.safeToSpendPaise).toBe(rupeesToPaise(10_000));
    expect(calc.daysUntilNextSalary).toBe(10);
    expect(calc.dailySpendingAllowancePaise).toBe(rupeesToPaise(1_000));
  });

  it("Keeps linked credit card statement due synchronized when edited via the Salary & Budget Editor", () => {
    const initialState = createInitialDemoLedgerState();
    const updated = applySalaryAndBudgetUpdate(initialState, {
      monthlyNetSalaryRupees: 115_000,
      salaryCreditDay: 1,
      nextSalaryDateIso: "2027-01-01",
      protectedSavingsRupees: 50_000,
      monthlySavingsGoalRupees: 10_000,
      cashTrackingEnabled: true,
      obligations: initialState.obligations.map((ob) => ({
        id: ob.id,
        title: ob.title,
        allocatedRupees: ob.allocatedPaise / 100,
        paidRupees: ob.id === "ob-cc-due" ? 5_000 : ob.paidPaise / 100,
        dueDateIso: ob.dueDateIso,
      })),
    });

    const calc = calculateSafeToSpend(updated);
    expect(calc.uncoveredCreditCommitmentsPaise).toBe(0);
    expect(calc.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(65_000));
    // Note: bank balance wasn't deducted since user adjusted paid amount manually in editor, so Safe-to-Spend increases by ₹5,000 without phantom uncovered card due
    expect(calc.safeToSpendPaise).toBe(rupeesToPaise(25_000));
  });

  it("Reduces Safe-to-Spend only by the excess amount when an obligation payment exceeds its reserved budget", () => {
    const initialState = createInitialDemoLedgerState();
    const afterHigherUtilities = applyAddTransaction(initialState, {
      entryType: "pay_obligation",
      amountRupees: 5_500, // ₹1,500 above the ₹4,000 utilities allocation
      merchant: "BESCOM & GAIL Gas BBPS",
      description: "Winter geyser spike electricity bill",
      paymentMode: "BBPS_UTILITY",
      category: "utilities",
      sourceAccountId: "acc-hdfc-salary",
      linkedObligationId: "ob-utilities",
    });

    const calc = calculateSafeToSpend(afterHigherUtilities);
    expect(calc.combinedBankBalancePaise).toBe(rupeesToPaise(144_500));
    expect(calc.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(66_000));
    expect(calc.safeToSpendPaise).toBe(rupeesToPaise(18_500));
  });

  it("Formats Indian Rupees accurately across thousands, lakhs, crores, paise, and negative shortfalls", () => {
    expect(formatINR(rupeesToPaise(150_000))).toBe("₹1,50,000");
    expect(formatINR(rupeesToPaise(12_500_000))).toBe("₹1,25,00,000");
    expect(formatINR(rupeesToPaise(-5_000))).toBe("-₹5,000");
    expect(formatINR(123_45)).toBe("₹123.45");
    expect(formatINR(rupeesToPaise(115_000), { compact: true })).toBe("₹1.15L");
  });
});
