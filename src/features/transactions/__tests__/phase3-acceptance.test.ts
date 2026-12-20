import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { POST as postCategorize } from "@/app/api/transactions/categorize/route";
import { POST as postExtract } from "@/app/api/transactions/extract/route";
import { rupeesToPaise } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  applyAddTransaction,
  applyPayObligationRemaining,
  applySaveMerchantMemoryRule,
} from "@/features/finance/engine/ledger-mutations";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import { assertOwnerUid } from "@/features/persistence/firestore-ledger-service";
import {
  applyApprovedImportBatchToLedger,
  evaluateDuplicateAndRiskSignals,
} from "../engine/reconciliation-and-risk";
import { parseCsvStatementText } from "../engine/statement-parser";

function createBaselineAcceptanceLedger(): FinancialLedgerState {
  const demo = createInitialDemoLedgerState();
  return {
    ...demo,
    transactions: [],
    merchantRules: [],
    imports: [],
  };
}

describe("Phase 3 — 12 Mandatory Transaction Import, Intelligence & Security Acceptance Tests", () => {
  it("Test 1: Imports 100 valid CSV transactions and parses all 100 records accurately in integer paise", () => {
    const csvPath = path.join(
      process.cwd(),
      "public",
      "samples",
      "hdfc-bank-statement-sample.csv"
    );
    const csvText = fs.readFileSync(csvPath, "utf8");

    const parsed = parseCsvStatementText({
      csvText,
      fileName: "hdfc-bank-statement-sample.csv",
    });

    expect(parsed.rows).toHaveLength(100);
    expect(parsed.skippedMalformedRows).toHaveLength(0);
    expect(parsed.reconciliation.hasRunningBalances).toBe(true);
    expect(parsed.reconciliation.isBalanced).toBe(true);
    expect(
      parsed.rows.every(
        (r) => Number.isSafeInteger(r.amountPaise) && r.amountPaise > 0
      )
    ).toBe(true);

    // Also verifies two ₹20 RAMESH ENTERPRISES payments on 09/12/2026 are both preserved
    const rameshDec9 = parsed.rows.filter(
      (r) =>
        r.transactionDateIso === "2026-12-09" &&
        r.amountPaise === rupeesToPaise(20) &&
        r.merchant.toUpperCase().includes("RAMESH ENTERPRISES")
    );
    expect(rameshDec9.length).toBeGreaterThanOrEqual(2);
    expect(rameshDec9.every((r) => r.includeInImport)).toBe(true);
  });

  it("Test 2: Importing the exact same statement twice skips confirmed duplicates so zero duplicates are added", () => {
    const base = createBaselineAcceptanceLedger();
    const targetAccId = base.config.primarySalaryAccountId;

    const sampleCsv = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance",
      '01/12/2026,"NEFT CR SALARY DEC",REF1001,,100000.00,200000.00',
      '03/12/2026,"UPI-SWIGGY ORDER-633700112233",633700112233,350.00,,199650.00',
      '05/12/2026,"BBPS BESCOM BILL",BBPS1003,2400.00,,197250.00',
    ].join("\n");

    const pass1Parsed = parseCsvStatementText({
      csvText: sampleCsv,
      fileName: "dec-pass1.csv",
    });
    const pass1Eval = evaluateDuplicateAndRiskSignals({
      rows: pass1Parsed.rows,
      existingTransactions: base.transactions,
      targetAccountOrCardId: targetAccId,
    });
    const pass1Commit = applyApprovedImportBatchToLedger({
      state: base,
      approvedRows: pass1Eval,
      targetAccountOrCardId: targetAccId,
      reconciliationMode: "historical_already_reflected",
      fileName: "dec-pass1.csv",
      sourceFormat: "csv",
    });

    expect(pass1Commit.importedTransactions).toHaveLength(3);
    expect(pass1Commit.nextState.transactions).toHaveLength(3);

    // Second import of identical statement
    const pass2Parsed = parseCsvStatementText({
      csvText: sampleCsv,
      fileName: "dec-pass1.csv",
    });
    const pass2Eval = evaluateDuplicateAndRiskSignals({
      rows: pass2Parsed.rows,
      existingTransactions: pass1Commit.nextState.transactions,
      targetAccountOrCardId: targetAccId,
    });

    expect(
      pass2Eval.every((r) => r.duplicateStatus === "confirmed_duplicate")
    ).toBe(true);
    expect(pass2Eval.every((r) => !r.includeInImport)).toBe(true);

    const pass2Commit = applyApprovedImportBatchToLedger({
      state: pass1Commit.nextState,
      approvedRows: pass2Eval,
      targetAccountOrCardId: targetAccId,
      reconciliationMode: "historical_already_reflected",
      fileName: "dec-pass1.csv",
      sourceFormat: "csv",
    });

    expect(pass2Commit.importedTransactions).toHaveLength(0);
    expect(pass2Commit.nextState.transactions).toHaveLength(3);
  });

  it("Test 3: Importing overlapping statements adds only genuinely new records", () => {
    const base = createBaselineAcceptanceLedger();
    const targetAccId = base.config.primarySalaryAccountId;

    const stmt1 = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance",
      '01/12/2026,"UPI-DMART GROCERIES",REF2001,1500.00,,98500.00',
      '05/12/2026,"UPI-ACT FIBERNET",REF2002,999.00,,97501.00',
      '10/12/2026,"UPI-ZOMATO LUNCH",REF2003,301.00,,97200.00',
    ].join("\n");

    // Overlaps on Dec 5 & Dec 10, adds 2 new rows on Dec 12 & Dec 15
    const stmt2Overlap = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.,Closing Balance",
      '05/12/2026,"UPI-ACT FIBERNET",REF2002,999.00,,97501.00',
      '10/12/2026,"UPI-ZOMATO LUNCH",REF2003,301.00,,97200.00',
      '12/12/2026,"UPI-APOLLO PHARMACY",REF2004,450.00,,96750.00',
      '15/12/2026,"POS-INDIAN OIL FUEL",REF2005,750.00,,96000.00',
    ].join("\n");

    const p1 = parseCsvStatementText({ csvText: stmt1, fileName: "s1.csv" });
    const e1 = evaluateDuplicateAndRiskSignals({
      rows: p1.rows,
      existingTransactions: base.transactions,
      targetAccountOrCardId: targetAccId,
    });
    const c1 = applyApprovedImportBatchToLedger({
      state: base,
      approvedRows: e1,
      targetAccountOrCardId: targetAccId,
      reconciliationMode: "historical_already_reflected",
      fileName: "s1.csv",
      sourceFormat: "csv",
    });
    expect(c1.nextState.transactions).toHaveLength(3);

    const p2 = parseCsvStatementText({
      csvText: stmt2Overlap,
      fileName: "s2.csv",
    });
    const e2 = evaluateDuplicateAndRiskSignals({
      rows: p2.rows,
      existingTransactions: c1.nextState.transactions,
      targetAccountOrCardId: targetAccId,
    });
    const c2 = applyApprovedImportBatchToLedger({
      state: c1.nextState,
      approvedRows: e2,
      targetAccountOrCardId: targetAccId,
      reconciliationMode: "historical_already_reflected",
      fileName: "s2.csv",
      sourceFormat: "csv",
    });

    expect(c2.importedTransactions).toHaveLength(2);
    expect(c2.batchSummary.skippedDuplicates).toBe(2);
    expect(c2.nextState.transactions).toHaveLength(5);
  });

  it("Test 4: Categorizing a merchant ('RAMESH ENTERPRISES') as Tea & saving the rule automatically categorizes future matching transactions", () => {
    const base = createBaselineAcceptanceLedger();
    const withRule = applySaveMerchantMemoryRule(base, {
      id: "mrule-ramesh-tea",
      merchantPattern: "ramesh enterprises",
      displayLabel: "Ramesh Tea Stall",
      detailedCategory: "tea_snacks",
      spendingPurpose: "discretionary",
      enabled: true,
      createdAtIso: "2026-12-10T10:00:00Z",
      updatedAtIso: "2026-12-10T10:00:00Z",
    });

    const futureCsv = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.",
      '18/12/2026,"UPI-RAMESH ENTERPRISES-ramesh99@okaxis-635200112233-Evening",635200112233,20.00,',
    ].join("\n");

    const parsedFuture = parseCsvStatementText({
      csvText: futureCsv,
      fileName: "future.csv",
      merchantRules: withRule.merchantRules,
    });

    expect(parsedFuture.rows).toHaveLength(1);
    expect(parsedFuture.rows[0]!.detailedCategory).toBe("tea_snacks");
    expect(parsedFuture.rows[0]!.spendingPurpose).toBe("discretionary");
    expect(parsedFuture.rows[0]!.categorizationSource).toBe("merchant_rule");
    expect(parsedFuture.rows[0]!.categorizationConfidence).toBeGreaterThanOrEqual(
      0.95
    );
  });

  it("Test 5: Importing historical expenses against an existing current balance does NOT deduct the balance twice", () => {
    const base = createBaselineAcceptanceLedger();
    const beforeSafe = calculateSafeToSpend(base);
    expect(beforeSafe.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(beforeSafe.safeToSpendPaise).toBe(rupeesToPaise(20_000));

    const histCsv = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.",
      '02/12/2026,"UPI-DMART GROCERIES",HIST01,4500.00,',
      '04/12/2026,"UPI-SWIGGY DINNER",HIST02,850.00,',
    ].join("\n");

    const parsed = parseCsvStatementText({
      csvText: histCsv,
      fileName: "historical.csv",
    });
    const evaluated = evaluateDuplicateAndRiskSignals({
      rows: parsed.rows,
      existingTransactions: base.transactions,
      targetAccountOrCardId: base.config.primarySalaryAccountId,
    });

    const committed = applyApprovedImportBatchToLedger({
      state: base,
      approvedRows: evaluated,
      targetAccountOrCardId: base.config.primarySalaryAccountId,
      reconciliationMode: "historical_already_reflected",
      fileName: "historical.csv",
      sourceFormat: "csv",
    });

    const afterSafe = calculateSafeToSpend(committed.nextState);
    expect(committed.nextState.transactions).toHaveLength(2);
    expect(afterSafe.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(afterSafe.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Test 6: Transferring ₹5,000 between owned accounts leaves combined balance and Safe-to-Spend unchanged", () => {
    const base = createBaselineAcceptanceLedger();
    const secondaryAcc = base.accounts.find(
      (a) => !a.isPrimarySalary && a.accountType !== "cash_wallet"
    )!;

    const afterTransfer = applyAddTransaction(base, {
      entryType: "internal_transfer",
      amountRupees: 5_000,
      merchant: "Self Transfer",
      description: "Move emergency buffer",
      paymentMode: "INTERNAL_TRANSFER",
      category: "internal_transfer",
      sourceAccountId: base.config.primarySalaryAccountId,
      destinationAccountId: secondaryAcc.id,
    });

    const breakdown = calculateSafeToSpend(afterTransfer);
    expect(breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Test 7: Paying ₹25,000 already-reserved rent keeps Safe-to-Spend unchanged at ₹20,000", () => {
    const base = createBaselineAcceptanceLedger();
    const afterRent = applyPayObligationRemaining(base, "ob-rent");
    const breakdown = calculateSafeToSpend(afterRent);

    expect(breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(125_000));
    expect(breakdown.remainingUnpaidObligationsPaise).toBe(
      rupeesToPaise(45_000)
    );
    expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Test 8: Adding ₹2,000 discretionary spending reduces Safe-to-Spend by ₹2,000 (to ₹18,000)", () => {
    const base = createBaselineAcceptanceLedger();
    const afterSpend = applyAddTransaction(base, {
      entryType: "discretionary_expense",
      amountRupees: 2_000,
      merchant: "Third Wave Coffee",
      description: "Coffee & snacks",
      paymentMode: "UPI",
      category: "dining_cafe",
      sourceAccountId: base.config.primarySalaryAccountId,
    });

    const breakdown = calculateSafeToSpend(afterSpend);
    expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(18_000));
  });

  it("Test 9: Flags an unusual high-value midnight payment with explainable factors while NOT applying time alerts to date-only rows", () => {
    const base = createBaselineAcceptanceLedger();
    const csv = [
      "Date,Time,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.",
      '08/12/2026,02:14:00,"POS-UNKNOWN LUXURY ELECTRONICS STORE",MID9901,32000.00,',
      '09/12/2026,,"UPI-ZEPTO GROCERIES",DATEONLY01,450.00,',
    ].join("\n");

    const parsed = parseCsvStatementText({ csvText: csv, fileName: "risk.csv" });
    const evaluated = evaluateDuplicateAndRiskSignals({
      rows: parsed.rows,
      existingTransactions: base.transactions,
      targetAccountOrCardId: base.config.primarySalaryAccountId,
      monthlyNetSalaryPaise: base.config.monthlyNetSalaryPaise,
    });

    const midnightRow = evaluated[0]!;
    const dateOnlyRow = evaluated[1]!;

    expect(midnightRow.hasExplicitTime).toBe(true);
    expect(midnightRow.riskTier).toBe("high");
    expect(midnightRow.riskScore).toBeGreaterThanOrEqual(70);
    expect(
      midnightRow.riskFactors.some((f) => f.toLowerCase().includes("late-night"))
    ).toBe(true);
    expect(
      midnightRow.riskFactors.some((f) => f.toLowerCase().includes("high debit"))
    ).toBe(true);

    // Date-only row must NEVER invent a timestamp or trigger late-night risk
    expect(dateOnlyRow.hasExplicitTime).toBe(false);
    expect(dateOnlyRow.transactionTime).toBeUndefined();
    expect(dateOnlyRow.riskTier).toBe("low");
    expect(dateOnlyRow.riskFactors).toHaveLength(0);
  });

  it("Test 10: Handles malformed rows, corrupted dates, and text amounts gracefully without crashing or creating corrupt records", () => {
    const messyCsv = [
      "Account Holder: Synthetic Test",
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.",
      '32/13/2026,"INVALID CALENDAR DATE ROW",BAD01,500.00,',
      '10/12/2026,"CORRUPTED AMOUNT TEXT",BAD02,NOT_A_NUMBER,',
      '11/12/2026,"ZERO AMOUNT ROW",BAD03,0.00,0.00',
      '12/12/2026,"",BAD04,250.00,',
      '14/12/2026,"UPI-VALID GROCERY PAYMENT",OK01,620.50,',
      "**End of Statement**,,,,",
    ].join("\n");

    const parsed = parseCsvStatementText({
      csvText: messyCsv,
      fileName: "messy.csv",
    });

    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]!.amountPaise).toBe(62050);
    expect(parsed.skippedMalformedRows.length).toBeGreaterThanOrEqual(4);
  });

  it("Test 11: Enforces cross-user isolation for transactions, merchantRules, and personal import/categorize API endpoints", async () => {
    // 1. Client Firestore UID guard rejects cross-user access
    expect(() => assertOwnerUid("uid-user-a", "uid-user-b")).toThrow(
      "Unauthorized user scope access denied."
    );

    // 2.Firestore security rules explicitly scope transactions & merchantRules to isOwner(userId)
    const rulesText = fs.readFileSync(
      path.join(process.cwd(), "firestore.rules"),
      "utf8"
    );
    expect(rulesText).toContain("match /transactions/{transactionId}");
    expect(rulesText).toContain("match /merchantRules/{ruleId}");
    expect(rulesText).toContain("request.auth.uid == userId");

    // 3. Server API endpoints reject unauthenticated personal-scope requests with HTTP 401
    const unauthCatReq = new Request(
      "http://localhost:3000/api/transactions/categorize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "personal",
          aiConsentGranted: true,
          items: [
            {
              stagingId: "s1",
              merchant: "RAMESH ENTERPRISES",
              description: "UPI",
              direction: "debit",
              amountRupees: 20,
              paymentMode: "UPI",
            },
          ],
        }),
      }
    );
    const unauthCatRes = await postCategorize(unauthCatReq);
    expect(unauthCatRes.status).toBe(401);

    const form = new FormData();
    form.set("scope", "personal");
    form.set(
      "file",
      new File(["%PDF-1.4 mock"], "stmt.pdf", { type: "application/pdf" })
    );
    const unauthExtReq = new Request(
      "http://localhost:3000/api/transactions/extract",
      {
        method: "POST",
        body: form,
      }
    );
    const unauthExtRes = await postExtract(unauthExtReq);
    expect(unauthExtRes.status).toBe(401);
  });

  it("Test 12: Canceling an import after staging & editing rows leaves ledger balances, transactions, and Safe-to-Spend untouched", () => {
    const base = createBaselineAcceptanceLedger();
    const snapshotBefore = JSON.stringify(base);
    const safeBefore = calculateSafeToSpend(base).safeToSpendPaise;

    const csv = [
      "Date,Narration,Chq./Ref.No.,Withdrawal Amt.,Deposit Amt.",
      '15/12/2026,"UPI-FLIPKART ORDER",CANCEL01,8999.00,',
    ].join("\n");

    const parsed = parseCsvStatementText({
      csvText: csv,
      fileName: "cancel-test.csv",
    });
    const staged = evaluateDuplicateAndRiskSignals({
      rows: parsed.rows,
      existingTransactions: base.transactions,
      targetAccountOrCardId: base.config.primarySalaryAccountId,
    });

    // User edits staged row then cancels wizard without calling applyApprovedImportBatchToLedger
    staged[0]!.amountPaise = rupeesToPaise(12_000);

    expect(JSON.stringify(base)).toBe(snapshotBefore);
    expect(calculateSafeToSpend(base).safeToSpendPaise).toBe(safeBefore);
    expect(base.transactions).toHaveLength(0);
  });

  it("Extracts synthetic readable PDF locally, rejects password-protected PDFs gracefully, and enforces AI consent on receipt images", async () => {
    // 1. Readable synthetic PDF -> local deterministic extraction (usedGeminiMultimodal: false)
    const pdfBytes = fs.readFileSync(
      path.join(
        process.cwd(),
        "public",
        "samples",
        "synthetic-bank-statement-sample.pdf"
      )
    );
    const pdfForm = new FormData();
    pdfForm.set("scope", "demo");
    pdfForm.set("aiConsentGranted", "false");
    pdfForm.set(
      "file",
      new File([pdfBytes], "synthetic-bank-statement-sample.pdf", {
        type: "application/pdf",
      })
    );
    const pdfRes = await postExtract(
      new Request("http://localhost:3000/api/transactions/extract", {
        method: "POST",
        body: pdfForm,
      })
    );
    expect(pdfRes.status).toBe(200);
    const pdfBody = (await pdfRes.json()) as {
      rows: unknown[];
      usedGeminiMultimodal: boolean;
    };
    expect(pdfBody.usedGeminiMultimodal).toBe(false);
    expect(pdfBody.rows.length).toBeGreaterThanOrEqual(5);

    // 2. Password-protected PDF (/Encrypt dictionary) -> 422 PASSWORD_PROTECTED_PDF
    const encryptedPdfForm = new FormData();
    encryptedPdfForm.set("scope", "demo");
    encryptedPdfForm.set(
      "file",
      new File(["%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj"], "locked.pdf", {
        type: "application/pdf",
      })
    );
    const encRes = await postExtract(
      new Request("http://localhost:3000/api/transactions/extract", {
        method: "POST",
        body: encryptedPdfForm,
      })
    );
    expect(encRes.status).toBe(422);
    const encBody = (await encRes.json()) as { code: string };
    expect(encBody.code).toBe("PASSWORD_PROTECTED_PDF");

    // 3. Receipt PNG without AI consent -> 422 AI_CONSENT_REQUIRED
    const pngBytes = fs.readFileSync(
      path.join(process.cwd(), "public", "samples", "sample-upi-receipt.png")
    );
    const pngForm = new FormData();
    pngForm.set("scope", "demo");
    pngForm.set("aiConsentGranted", "false");
    pngForm.set(
      "file",
      new File([pngBytes], "sample-upi-receipt.png", { type: "image/png" })
    );
    const pngRes = await postExtract(
      new Request("http://localhost:3000/api/transactions/extract", {
        method: "POST",
        body: pngForm,
      })
    );
    expect(pngRes.status).toBe(422);
    const pngBody = (await pngRes.json()) as { code: string };
    expect(pngBody.code).toBe("AI_CONSENT_REQUIRED");
  });
});
