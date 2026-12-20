import type { InboxSourceKind } from "../types";

export interface JuryDemoScenario {
  id: string;
  numberLabel: string;
  title: string;
  subtitle: string;
  categoryBadge: "Income" | "Corroboration" | "Anomaly" | "Scam Shield" | "Merchant Memory" | "QR Guard";
  kind: "inbox_messages" | "scam_scan" | "fake_credit_verify" | "qr_payload";
  messages?: {
    sourceKind: InboxSourceKind;
    label: string;
    rawText: string;
  }[];
  scamMessageText?: string;
  fakeCreditText?: string;
  qrPayload?: string;
  qrContextClaim?: "paying_merchant" | "someone_said_scan_to_receive_money";
}

/**
 * All 8 Fictional Synthetic Jury Scenarios required by Phase 3.5 Section 13.
 * Clearly labeled as synthetic demonstration data.
 */
export const FICTIONAL_JURY_SCENARIOS: JuryDemoScenario[] = [
  {
    id: "scenario-1-salary",
    numberLabel: "Scenario 01",
    title: "₹1,00,000 Next-Cycle Salary Received (Held Until Confirmed)",
    subtitle: "Fictional Jan 2027 NEFT salary SMS — carries forward unpaid Dec arrears & reserves Jan bills/goal once",
    categoryBadge: "Income",
    kind: "inbox_messages",
    messages: [
      {
        sourceKind: "bank_sms",
        label: "HDFC Bank Salary SMS (Synthetic)",
        rawText:
          "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 01-01-2027 at 09:15 AM by NEFT-INFOSYS TECH DEMO SALARY JAN. Ref: HDFCN2700100991.",
      },
    ],
  },
  {
    id: "scenario-2-corroboration",
    numberLabel: "Scenario 02",
    title: "Same ₹450 Swiggy Payment Across 3 Sources",
    subtitle: "PhonePe notification + HDFC SMS + Bank Email -> Corroborated & counted ONCE",
    categoryBadge: "Corroboration",
    kind: "inbox_messages",
    messages: [
      {
        sourceKind: "upi_notification",
        label: "PhonePe App Notification (1:30:00 PM)",
        rawText:
          "PhonePe: Paid ₹450.00 to Swiggy on 20/12/2026 at 1:30 PM via HDFC Bank XX4821. UPI Ref: 635413309911.",
      },
      {
        sourceKind: "bank_sms",
        label: "HDFC Bank SMS (1:30:05 PM)",
        rawText:
          "Rs.450.00 debited from a/c **4821 on 20-12-2026 at 13:30:05 to VPA swiggy@icici (UPI Ref No 635413309911). Avl Bal: Rs.99,550.00.",
      },
      {
        sourceKind: "transaction_email",
        label: "Bank Confirmation Email (1:30:12 PM)",
        rawText:
          "From: alerts@hdfcbank-demo.example\nSubject: Debit Alert\nDear Customer, INR 450.00 has been debited from your HDFC Bank Account XXXX4821 towards SWIGGY on 20 Dec 2026 13:30:12. UPI Reference: 635413309911.",
      },
    ],
  },
  {
    id: "scenario-3-midnight-beneficiary",
    numberLabel: "Scenario 03",
    title: "₹35,000 Payment at 2:34 AM to New Beneficiary",
    subtitle: "Triggers Night Window (11 PM–6 AM) + Large + First-Time Beneficiary alerts",
    categoryBadge: "Anomaly",
    kind: "inbox_messages",
    messages: [
      {
        sourceKind: "bank_sms",
        label: "02:34 AM High-Value IMPS Alert (Synthetic)",
        rawText:
          "HDFC Bank: Rs.35,000.00 sent from a/c XX4821 to ZORVEX ENTERPRISES on 20-12-2026 at 02:34 AM via IMPS Ref: 635402348899.",
      },
    ],
  },
  {
    id: "scenario-4-fake-kyc",
    numberLabel: "Scenario 04",
    title: "Fake SBI KYC Suspension Phishing Message",
    subtitle: "Fictional lookalike domain + urgency threat scanned via deterministic + Gemini Shield",
    categoryBadge: "Scam Shield",
    kind: "scam_scan",
    scamMessageText:
      "Dear Customer, Your SBI YONO Account & PAN KYC has expired today. Account will be blocked in 2 hours. Immediately update PAN & KYC at http://sbi-kyc-portal-verify-demo.xyz or install SBI_KYC_Update.apk.",
  },
  {
    id: "scenario-5-fake-credit-refund",
    numberLabel: "Scenario 05",
    title: "Fake ₹15,000 Credit Claim Requesting Urgent Refund",
    subtitle: "Checks real ledger records & warns before returning unverified money",
    categoryBadge: "Scam Shield",
    kind: "fake_credit_verify",
    fakeCreditText:
      "Rs. 15,000.00 credited to your A/c XX4821 via UPI. Hi! I accidentally sent ₹15,000 to your number by mistake for a medical emergency—please send the money back immediately to 9898000000@okaxis!",
  },
  {
    id: "scenario-6-daily-tea",
    numberLabel: "Scenario 06",
    title: "Two Legitimate ₹20 Tea Payments + Merchant Learning",
    subtitle: "Morning & evening ₹20 RAMESH ENTERPRISES payments stay separate & learnable",
    categoryBadge: "Merchant Memory",
    kind: "inbox_messages",
    messages: [
      {
        sourceKind: "bank_sms",
        label: "Morning ₹20 UPI Payment (10:15 AM)",
        rawText:
          "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 10:15 AM to RAMESH ENTERPRISES (UPI Ref No 635410150001).",
      },
      {
        sourceKind: "bank_sms",
        label: "Evening ₹20 UPI Payment (04:45 PM)",
        rawText:
          "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 04:45 PM to RAMESH ENTERPRISES (UPI Ref No 635416450002).",
      },
    ],
  },
  {
    id: "scenario-7-split-payments",
    numberLabel: "Scenario 07",
    title: "Repeated ₹4,900 Split Payments Within Minutes",
    subtitle: "Detects rapid structuring just under the ₹5,000 unknown-beneficiary threshold",
    categoryBadge: "Anomaly",
    kind: "inbox_messages",
    messages: [
      {
        sourceKind: "bank_sms",
        label: "Transfer 1 of 3 — ₹4,900 (11:10:10 AM)",
        rawText:
          "Rs.4,900.00 debited from a/c **4821 on 20-12-2026 at 11:10:10 to VPA quicktrade@ybl (UPI Ref No 635411101001).",
      },
      {
        sourceKind: "bank_sms",
        label: "Transfer 2 of 3 — ₹4,900 (11:11:05 AM)",
        rawText:
          "Rs.4,900.00 debited from a/c **4821 on 20-12-2026 at 11:11:05 to VPA quicktrade@ybl (UPI Ref No 635411110502).",
      },
      {
        sourceKind: "bank_sms",
        label: "Transfer 3 of 3 — ₹4,900 (11:11:48 AM)",
        rawText:
          "Rs.4,900.00 debited from a/c **4821 on 20-12-2026 at 11:11:48 to VPA quicktrade@ybl (UPI Ref No 635411114803).",
      },
    ],
  },
  {
    id: "scenario-8-qr-exceeds-safe",
    numberLabel: "Scenario 08",
    title: "UPI QR Payment Request Exceeding Safe-to-Spend",
    subtitle: "Decodes ₹28,500 UPI QR locally without initiating payment & warns of ₹8,500 shortfall",
    categoryBadge: "QR Guard",
    kind: "qr_payload",
    qrPayload:
      "upi://pay?pa=luxury.gadgets.demo@okaxis&pn=Luxury%20Gadget%20Hub&am=28500.00&cu=INR&tn=Fictional%20Demo%20Order%20991",
    qrContextClaim: "paying_merchant",
  },
];
