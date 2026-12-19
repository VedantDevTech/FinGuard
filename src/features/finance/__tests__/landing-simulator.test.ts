import { describe, expect, it } from "vitest";
import { rupeesToPaise } from "../currency";
import {
  calculateLandingSimulation,
  DEFAULT_SIMULATOR_INPUTS,
} from "../engine/landing-simulator";

describe("FinGuard AI — Landing Page Interactive Simulator Engine", () => {
  it("Computes default baseline Safe-to-Spend = ₹20,000 without double-counting EMIs", () => {
    const res = calculateLandingSimulation(DEFAULT_SIMULATOR_INPUTS);

    expect(res.breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(res.breakdown.protectedSavingsPaise).toBe(rupeesToPaise(50_000));
    expect(res.essentialExclEmiPaise).toBe(rupeesToPaise(55_000));
    expect(res.emiObligationsPaise).toBe(rupeesToPaise(15_000));
    expect(res.totalCommitmentsPaise).toBe(rupeesToPaise(70_000));
    expect(res.breakdown.remainingUnpaidObligationsPaise).toBe(
      rupeesToPaise(70_000)
    );
    expect(res.breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
    expect(res.breakdown.isShortfall).toBe(false);
    expect(res.emiToIncomePercent).toBe(15);
  });

  it("Counts EMI increases exactly once and detects negative shortfalls accurately", () => {
    const res = calculateLandingSimulation({
      ...DEFAULT_SIMULATOR_INPUTS,
      emiObligationsRupees: 40_000, // +₹25,000 higher EMI
    });

    expect(res.totalCommitmentsPaise).toBe(rupeesToPaise(95_000));
    expect(res.breakdown.safeToSpendPaise).toBe(rupeesToPaise(-5_000));
    expect(res.breakdown.isShortfall).toBe(true);
    expect(res.breakdown.shortfallAmountPaise).toBe(rupeesToPaise(5_000));
  });

  it("Keeps existing savings 100% protected when visitor increases existing savings slider", () => {
    const res = calculateLandingSimulation({
      ...DEFAULT_SIMULATOR_INPUTS,
      existingSavingsRupees: 200_000,
    });

    expect(res.breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(300_000));
    expect(res.breakdown.protectedSavingsPaise).toBe(rupeesToPaise(200_000));
    expect(res.breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });
});
