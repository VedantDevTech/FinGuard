import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { POST as postScanMessage } from "@/app/api/security/scan-message/route";
import { rupeesToPaise } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { applyAddTransaction } from "@/features/finance/engine/ledger-mutations";
import {
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
} from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import { assertOwnerUid } from "@/features/persistence/firestore-ledger-service";
import {
  analyzeUpiQrPayload,
  decodeQrFromRgbaPixels,
  verifyClaimedIncomingPayment,
} from "@/features/security/engine/scam-and-qr-engine";
import {
  confirmPendingInboxCredit,
  ingestFinancialMessageToLedger,
} from "../engine/multi-source-reconciler";

const ORIGINAL_GEMINI_KEY = process.env.GEMINI_API_KEY;

function createCleanInboxTestLedger(): FinancialLedgerState {
  const demo = createInitialDemoLedgerState();
  return {
    ...demo,
    transactions: [],
    inboxItems: [],
    transactionEvidence: [],
    securityAlerts: [],
    merchantRules: [],
  };
}

/**
 * Minimal pure-Node PNG RGBA decoder for verifying `sample-high-value-upi-qr.png`
 * with `jsQR` inside Vitest without native canvas dependencies.
 */
function decodeSimplePngToRgba(pngBuf: Buffer): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks: Buffer[] = [];

  while (offset < pngBuf.length) {
    const length = pngBuf.readUInt32BE(offset);
    const type = pngBuf.subarray(offset + 4, offset + 8).toString("ascii");
    const data = pngBuf.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9]!;
    } else if (type === "IDAT") {
      idatChunks.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 4;
  const stride = width * channels;
  const recon = Buffer.alloc(height * stride);

  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const raw = inflated[y * (stride + 1) + 1 + x]!;
      const left = x >= channels ? recon[y * stride + x - channels]! : 0;
      const up = y > 0 ? recon[(y - 1) * stride + x]! : 0;
      const upLeft =
        y > 0 && x >= channels ? recon[(y - 1) * stride + x - channels]! : 0;

      let val = raw;
      if (filter === 1) val = (raw + left) & 0xff;
      else if (filter === 2) val = (raw + up) & 0xff;
      else if (filter === 3) val = (raw + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) val = (raw + paeth(left, up, upLeft)) & 0xff;

      recon[y * stride + x] = val;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (channels === 4) {
      rgba[i * 4] = recon[i * 4]!;
      rgba[i * 4 + 1] = recon[i * 4 + 1]!;
      rgba[i * 4 + 2] = recon[i * 4 + 2]!;
      rgba[i * 4 + 3] = recon[i * 4 + 3]!;
    } else if (channels === 3) {
      rgba[i * 4] = recon[i * 3]!;
      rgba[i * 4 + 1] = recon[i * 3 + 1]!;
      rgba[i * 4 + 2] = recon[i * 3 + 2]!;
      rgba[i * 4 + 3] = 255;
    } else {
      const g = recon[i]!;
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
  }

  return { width, height, rgba };
}

describe("Phase 3.5 — 15 Mandatory FinGuard Shield & Multi-Source Inbox Acceptance Tests", () => {
  afterEach(() => {
    if (ORIGINAL_GEMINI_KEY === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = ORIGINAL_GEMINI_KEY;
    }
  });

  it("Test 1: Same ₹450 Swiggy transaction arriving from three sources (PhonePe + HDFC SMS + Bank Email) counts ONCE", () => {
    const base = createCleanInboxTestLedger();
    const safeBefore = calculateSafeToSpend(base).safeToSpendPaise;

    const r1 = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "upi_notification",
      rawText:
        "PhonePe: Paid ₹450.00 to Swiggy on 20/12/2026 at 1:30 PM via HDFC Bank XX4821. UPI Ref: 635413309911.",
    });

    const r2 = ingestFinancialMessageToLedger({
      state: r1.nextState,
      sourceHint: "bank_sms",
      rawText:
        "Rs.450.00 debited from a/c **4821 on 20-12-2026 at 13:30:05 to VPA swiggy@icici (UPI Ref No 635413309911).",
    });

    const r3 = ingestFinancialMessageToLedger({
      state: r2.nextState,
      sourceHint: "transaction_email",
      rawText:
        "From: alerts@hdfcbank-demo.example\nDear Customer, INR 450.00 has been debited from your HDFC Bank Account XXXX4821 towards SWIGGY on 20 Dec 2026 13:30:12. UPI Reference: 635413309911.",
    });

    expect(r3.nextState.transactions).toHaveLength(1);
    const canonical = r3.nextState.transactions[0]!;
    expect(canonical.amountPaise).toBe(rupeesToPaise(450));
    expect(canonical.verificationStatus).toBe("corroborated");
    expect(canonical.supportingEvidenceCount).toBe(3);
    expect(r3.nextState.transactionEvidence).toHaveLength(3);

    const safeAfter = calculateSafeToSpend(r3.nextState).safeToSpendPaise;
    expect(safeBefore - safeAfter).toBe(rupeesToPaise(450));
  });

  it("Test 2: Two legitimate identical ₹20 tea payments remain separate canonical transactions", () => {
    const base = createCleanInboxTestLedger();
    const safeBefore = calculateSafeToSpend(base).safeToSpendPaise;

    const morningTea = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 10:15 AM to RAMESH ENTERPRISES (UPI Ref No 635410150001).",
    });

    const eveningTea = ingestFinancialMessageToLedger({
      state: morningTea.nextState,
      sourceHint: "bank_sms",
      rawText:
        "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 04:45 PM to RAMESH ENTERPRISES (UPI Ref No 635416450002).",
    });

    expect(eveningTea.nextState.transactions).toHaveLength(2);
    const safeAfter = calculateSafeToSpend(eveningTea.nextState).safeToSpendPaise;
    expect(safeBefore - safeAfter).toBe(rupeesToPaise(40));
  });

  it("Test 3: Unverified salary messages do NOT increase balances or Safe-to-Spend", () => {
    const base = createCleanInboxTestLedger();
    const beforeBreakdown = calculateSafeToSpend(base);

    const ingestedSalary = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 20-12-2026 at 09:15 AM by NEFT-INFOSYS TECH DEMO SALARY DEC. Ref: HDFCN2635400991.",
    });

    const unverifiedBreakdown = calculateSafeToSpend(ingestedSalary.nextState);
    expect(ingestedSalary.inboxItem.verificationStatus).toBe(
      "pending_verification"
    );
    expect(unverifiedBreakdown.combinedBankBalancePaise).toBe(
      beforeBreakdown.combinedBankBalancePaise
    );
    expect(unverifiedBreakdown.safeToSpendPaise).toBe(
      beforeBreakdown.safeToSpendPaise
    );
  });

  it("Test 4: Confirmed salary updates financial planning ONCE and remains idempotent", () => {
    const base = createCleanInboxTestLedger();
    const beforeBreakdown = calculateSafeToSpend(base);

    const ingestedSalary = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 20-12-2026 at 09:15 AM by NEFT-INFOSYS TECH DEMO SALARY DEC. Ref: HDFCN2635400991.",
    });

    const confirmedOnce = confirmPendingInboxCredit(
      ingestedSalary.nextState,
      ingestedSalary.inboxItem.id
    );
    const confirmedTwice = confirmPendingInboxCredit(
      confirmedOnce,
      ingestedSalary.inboxItem.id
    );

    const afterBreakdown = calculateSafeToSpend(confirmedTwice);
    expect(afterBreakdown.combinedBankBalancePaise).toBe(
      beforeBreakdown.combinedBankBalancePaise + rupeesToPaise(100_000)
    );
    expect(confirmedTwice.config.monthlyNetSalaryPaise).toBe(
      rupeesToPaise(100_000)
    );
    expect(
      confirmedTwice.transactions.filter((t) => t.category === "salary")
    ).toHaveLength(1);
  });

  it("Test 5: Internal transfers between owned accounts do NOT increase monthly income", () => {
    const base = createCleanInboxTestLedger();
    const secondary = base.accounts.find(
      (a) => !a.isPrimarySalary && a.accountType !== "cash_wallet"
    )!;

    const withTransfer = applyAddTransaction(base, {
      entryType: "internal_transfer",
      amountRupees: 12_000,
      merchant: "Own Account Transfer",
      description: "Sweep to savings",
      paymentMode: "INTERNAL_TRANSFER",
      category: "internal_transfer",
      sourceAccountId: base.config.primarySalaryAccountId,
      destinationAccountId: secondary.id,
      timestampIso: "2026-12-20T11:00:00+05:30",
    });

    const trend = calculateMonthlyCashflowTrend(withTransfer);
    const decPoint = trend.find((p) => p.cycleMonth === "2026-12");
    expect(decPoint?.incomePaise ?? 0).toBe(0);
    expect(decPoint?.internalTransfersPaise).toBe(rupeesToPaise(12_000));
    expect(calculateSafeToSpend(withTransfer).combinedBankBalancePaise).toBe(
      calculateSafeToSpend(base).combinedBankBalancePaise
    );
  });

  it("Test 6: Refunds reconcile with original expenses and reduce net consumption expenditure", () => {
    const base = createCleanInboxTestLedger();

    // 1. Original ₹1,500 Myntra debit
    const afterPurchase = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "Rs.1,500.00 debited from a/c **4821 on 18-12-2026 at 14:10:00 to MYNTRA DESIGNS (UPI Ref No 635214100011).",
    }).nextState;

    // 2. ₹1,500 Myntra refund arrives and is confirmed
    const refundIngest = ingestFinancialMessageToLedger({
      state: afterPurchase,
      sourceHint: "bank_sms",
      rawText:
        "Rs.1,500.00 credited to a/c **4821 on 20-12-2026 by MYNTRA DESIGNS REFUND ORDER RETURN (UPI Ref No 635415009922).",
    });
    const afterRefundConfirmed = confirmPendingInboxCredit(
      refundIngest.nextState,
      refundIngest.inboxItem.id
    );

    const originalDebit = afterRefundConfirmed.transactions.find(
      (t) => t.kind === "expense"
    )!;
    const refundTxn = afterRefundConfirmed.transactions.find(
      (t) => t.kind === "refund"
    )!;

    expect(refundTxn.reconciledWithTransactionId).toBe(originalDebit.id);
    expect(originalDebit.verificationStatus).toBe("reversed");

    const trend = calculateMonthlyCashflowTrend(afterRefundConfirmed);
    const decPoint = trend.find((p) => p.cycleMonth === "2026-12")!;
    expect(decPoint.totalConsumptionPaise).toBe(0);
  });

  it("Test 7: A suspicious 02:34 AM high-value payment to a new beneficiary generates an explainable high-risk alert", () => {
    const base = createCleanInboxTestLedger();
    const res = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs.35,000.00 sent from a/c XX4821 to ZORVEX ENTERPRISES on 20-12-2026 at 02:34 AM via IMPS Ref: 635402348899.",
    });

    expect(res.inboxItem.riskTier).toBe("high");
    expect(res.inboxItem.riskScore).toBeGreaterThanOrEqual(70);
    expect(
      res.inboxItem.riskIndicators.some((f) => f.includes("night-window"))
    ).toBe(true);
    expect(
      res.inboxItem.riskIndicators.some((f) =>
        f.includes("First-time beneficiary")
      )
    ).toBe(true);
    expect(res.createdAlert?.severity).toBe("high");
  });

  it("Test 8: A fake ₹15,000 credit message requesting an urgent refund cannot modify the ledger and warns the user", () => {
    const base = createCleanInboxTestLedger();
    const balanceBefore = calculateSafeToSpend(base).combinedBankBalancePaise;
    const fakeMsg =
      "Rs. 15,000.00 credited to your A/c XX4821 via UPI. Hi! I accidentally sent ₹15,000 to your number by mistake—please send the money back immediately!";

    const res = ingestFinancialMessageToLedger({
      state: base,
      rawText: fakeMsg,
    });

    expect(calculateSafeToSpend(res.nextState).combinedBankBalancePaise).toBe(
      balanceBefore
    );
    expect(res.inboxItem.resolutionStatus).toBe("security_quarantined");

    const verification = verifyClaimedIncomingPayment({
      claimedMessageText: fakeMsg,
      ledger: res.nextState,
    });
    expect(verification.hasExactVerifiedMatch).toBe(false);
    expect(verification.hasRefundUrgencyPressure).toBe(true);
    expect(verification.verdictBanner).toBe(
      "Payment not verified. Check your official bank application before returning any money."
    );
  });

  it("Test 9: Local QR decoding extracts UPI fields, warns when exceeding Safe-to-Spend or used as a 'receive' trap, and NEVER initiates payment", () => {
    const base = createCleanInboxTestLedger();
    const snapshotBefore = JSON.stringify(base);

    const qrPngBytes = fs.readFileSync(
      path.join(process.cwd(), "public", "samples", "sample-high-value-upi-qr.png")
    );
    const { width, height, rgba } = decodeSimplePngToRgba(qrPngBytes);
    const decodedText = decodeQrFromRgbaPixels(rgba, width, height);

    expect(decodedText).toContain("upi://pay?");
    expect(decodedText).toContain("am=28500.00");

    const analysis = analyzeUpiQrPayload({
      rawQrText: decodedText!,
      ledger: base,
      userContextClaim: "someone_said_scan_to_receive_money",
    });

    expect(analysis.isValidUpiPayload).toBe(true);
    expect(analysis.payeeName).toBe("Luxury Gadget Hub");
    expect(analysis.payeeUpiId).toBe("luxury.gadgets.demo@okaxis");
    expect(analysis.requestedAmountPaise).toBe(rupeesToPaise(28_500));
    expect(analysis.exceedsSafeToSpend).toBe(true);
    expect(analysis.claimedAsReceivingMoneyTrap).toBe(true);
    expect(analysis.riskTier).toBe("high");
    // Ledger remains 100% untouched — zero payment initiated
    expect(JSON.stringify(base)).toBe(snapshotBefore);
  });

  it("Test 10: Missing Gemini credentials return a transparent error (HTTP 503 missing_credentials) without fabricating AI output", async () => {
    delete process.env.GEMINI_API_KEY;

    const req = new Request("http://localhost:3000/api/security/scan-message", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.10",
      },
      body: JSON.stringify({
        scope: "demo",
        messageText:
          "Your SBI KYC expired today. Update immediately at http://sbi-kyc-fake.xyz",
      }),
    });

    const res = await postScanMessage(req);
    expect(res.status).toBe(503);
    const body = (await res.json()) as {
      mode: string;
      transparentError?: string;
      riskLevel: string;
    };
    expect(body.mode).toBe("missing_credentials");
    expect(body.transparentError).toContain("GEMINI_API_KEY");
    expect(["high", "critical"]).toContain(body.riskLevel);
  });

  it("Test 11: Unrelated personal messages and promotional texts are discarded without creating transactions", () => {
    const base = createCleanInboxTestLedger();
    const r1 = ingestFinancialMessageToLedger({
      state: base,
      rawText: "Hey Rahul, let's meet at 7:30 PM near Indiranagar metro!",
    });
    const r2 = ingestFinancialMessageToLedger({
      state: r1.nextState,
      rawText:
        "Congratulations! You are eligible for a pre-approved loan up to Rs. 5,00,000. Apply now!",
    });

    expect(r1.inboxItem.resolutionStatus).toBe("discarded_non_financial");
    expect(r2.inboxItem.resolutionStatus).toBe("discarded_non_financial");
    expect(r2.nextState.transactions).toHaveLength(0);
  });

  it("Test 12: OTP-containing messages are strictly excluded from external AI processing", async () => {
    process.env.GEMINI_API_KEY = "mock-test-key-never-called";

    const req = new Request("http://localhost:3000/api/security/scan-message", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.12",
      },
      body: JSON.stringify({
        scope: "demo",
        messageText:
          "739104 is your secret OTP for HDFC NetBanking. Share this OTP at http://hdfc-cancel.xyz to stop debit.",
      }),
    });

    const res = await postScanMessage(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      mode: string;
      transparentError?: string;
    };
    expect(body.mode).toBe("otp_excluded");
    expect(body.transparentError).toContain("excluded from external AI");
  });

  it("Test 13: Date-only messages without timestamps do NOT generate midnight/night-window transaction alerts", () => {
    const base = createCleanInboxTestLedger();
    const res = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "Rs.3,200.00 debited from a/c **4821 on 20-12-2026 to DMART AVENUE SUPERMARTS (UPI Ref No 635499887766).",
    });

    expect(res.parsed.hasExplicitTime).toBe(false);
    expect(res.parsed.transactionTime).toBeUndefined();
    expect(
      res.inboxItem.riskIndicators.some((f) => f.includes("night-window"))
    ).toBe(false);
  });

  it("Test 14: Enforces strict cross-user isolation across financialInbox, transactionEvidence, securityAlerts, and /api/security/scan-message", async () => {
    expect(() => assertOwnerUid("uid-priya", "uid-vikram")).toThrow(
      "Unauthorized user scope access denied."
    );

    const rules = fs.readFileSync(
      path.join(process.cwd(), "firestore.rules"),
      "utf8"
    );
    expect(rules).toContain("match /financialInbox/{itemId}");
    expect(rules).toContain("match /transactionEvidence/{evidenceId}");
    expect(rules).toContain("match /securityAlerts/{alertId}");
    expect(rules).toContain("match /securityPreferences/{prefId}");

    const unauthReq = new Request(
      "http://localhost:3000/api/security/scan-message",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "personal",
          messageText: "Suspicious test",
        }),
      }
    );
    const unauthRes = await postScanMessage(unauthReq);
    expect(unauthRes.status).toBe(401);
  });

  it("Test 15: Existing Phase 1 Safe-to-Spend invariants (₹1,50,000 − ₹50,000 − ₹70,000 − ₹10,000 = ₹20,000 & reserved rent payment) continue passing", () => {
    const base = createCleanInboxTestLedger();
    const baseline = calculateSafeToSpend(base);
    expect(baseline.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(baseline.protectedSavingsPaise).toBe(rupeesToPaise(50_000));
    expect(baseline.remainingUnpaidObligationsPaise).toBe(rupeesToPaise(70_000));
    expect(baseline.remainingSavingsReservationPaise).toBe(
      rupeesToPaise(10_000)
    );
    expect(baseline.safeToSpendPaise).toBe(rupeesToPaise(20_000));

    // Paying already-reserved ₹25,000 rent via Inbox SMS reduces balance AND unpaid obligations equally -> Safe-to-Spend stays ₹20,000!
    const rentPaid = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs.25,000.00 debited from a/c **4821 on 20-12-2026 to House Rent Landlord via UPI Ref No 635412008811.",
    });
    const afterRent = calculateSafeToSpend(rentPaid.nextState);
    expect(afterRent.combinedBankBalancePaise).toBe(rupeesToPaise(125_000));
    expect(afterRent.remainingUnpaidObligationsPaise).toBe(
      rupeesToPaise(45_000)
    );
    expect(afterRent.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });
});
