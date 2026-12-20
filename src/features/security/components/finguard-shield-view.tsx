"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  PhoneCall,
  QrCode,
  ScanSearch,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AuthProfile } from "@/features/auth/auth-context";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type { FinancialLedgerState } from "@/features/finance/types";
import type {
  DecodedUpiQrAnalysis,
  FakeCreditVerificationReport,
  ScamScanResult,
  SecurityAlertNotification,
  SecurityPreferences,
} from "@/features/inbox/types";
import { DEFAULT_SECURITY_PREFERENCES } from "@/features/security/engine/adaptive-risk-engine";
import {
  analyzeUpiQrPayload,
  decodeQrFromRgbaPixels,
  verifyClaimedIncomingPayment,
} from "@/features/security/engine/scam-and-qr-engine";
import { AddTransactionModal } from "@/features/transactions/components/add-transaction-modal";
import { FcmDevicesPreferencesCard } from "@/features/notifications/components/fcm-devices-preferences-card";
import { cn } from "@/lib/utils";

interface FinGuardShieldViewProps {
  workspaceMode: "demo" | "personal";
  ledger: FinancialLedgerState;
  userProfile?: AuthProfile | null;
  getAuthToken?: () => Promise<string | null>;
  onSignOut?: () => void;
  onResetDemo?: () => void;
  onAddTransaction: (input: AddTransactionInput) => void | Promise<void>;
  onUpdateSalaryAndBudget: (
    update: SalaryBudgetUpdateInput
  ) => void | Promise<void>;
  onReviewTransactionRisk: (
    transactionId: string,
    decision: "confirmed_safe" | "marked_suspicious" | "dismissed"
  ) => void | Promise<void>;
  onResolveSecurityAlert: (
    alertId: string,
    status: "recognized_safe" | "marked_suspicious" | "dismissed"
  ) => void | Promise<void>;
  onSaveSecurityPreferences: (
    prefs: SecurityPreferences
  ) => void | Promise<void>;
}

const SCAM_SAMPLE_PRESETS = [
  {
    label: "Fake SBI KYC Link",
    text: "Dear Customer, Your SBI YONO Account & PAN KYC has expired today. Account will be blocked in 2 hours. Update immediately at http://sbi-kyc-portal-verify-demo.xyz or install SBI_KYC_Update.apk.",
  },
  {
    label: "Electricity Disconnect Tonight",
    text: "Dear Consumer, Your Electricity power will be disconnected tonight at 9:30 PM from EB Office because previous month bill was not updated. Immediately contact officer on WhatsApp and install QuickBillSupport.apk.",
  },
  {
    label: "Digital Arrest Impersonation",
    text: "URGENT NOTICE FROM MUMBAI CRIME BRANCH & CBI: An international parcel in your Aadhaar name was seized by Customs. Stay on video call under Digital Arrest and transfer ₹85,000 to RBI verification account immediately.",
  },
  {
    label: "OTP Phishing Test (Excluded from AI)",
    text: "849201 is your secret OTP forRs 25,000 transfer. Share this OTP code on http://hdfc-refund-verify.top to cancel.",
  },
];

const MONTH_NAMES: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "May",
  "06": "Jun",
  "07": "Jul",
  "08": "Aug",
  "09": "Sep",
  "10": "Oct",
  "11": "Nov",
  "12": "Dec",
};

export function FinGuardShieldView({
  workspaceMode,
  ledger,
  userProfile,
  getAuthToken,
  onSignOut,
  onResetDemo,
  onAddTransaction,
  onUpdateSalaryAndBudget,
  onReviewTransactionRisk,
  onResolveSecurityAlert,
  onSaveSecurityPreferences,
}: FinGuardShieldViewProps) {
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const scamImageRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<
    "scam_scanner" | "fake_credit" | "qr_guard" | "alerts_and_prefs"
  >("scam_scanner");

  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  // Scam Scanner State
  const [scamInput, setScamInput] = useState(SCAM_SAMPLE_PRESETS[0]!.text);
  const [scamScreenshot, setScamScreenshot] = useState<File | null>(null);
  const [scanningScam, setScanningScam] = useState(false);
  const [scamResult, setScamResult] = useState<ScamScanResult | null>(null);

  // Fake Money-Received Verifier State
  const [fakeCreditInput, setFakeCreditInput] = useState(
    "Rs. 15,000.00 credited to your A/c XX4821. Hi, I accidentally sent ₹15,000 to your UPI number by mistake for a hospital emergency—please send the money back immediately!"
  );
  const [fakeCreditReport, setFakeCreditReport] =
    useState<FakeCreditVerificationReport | null>(null);

  // Local UPI QR Guard State
  const [qrRawInput, setQrRawInput] = useState(
    "upi://pay?pa=luxury.gadgets.demo@okaxis&pn=Luxury%20Gadget%20Hub&am=28500.00&cu=INR&tn=Fictional%20Demo%20Order%20991"
  );
  const [qrContextClaim, setQrContextClaim] = useState<
    "paying_merchant" | "someone_said_scan_to_receive_money"
  >("paying_merchant");
  const [qrAnalysis, setQrAnalysis] = useState<DecodedUpiQrAnalysis | null>(
    null
  );
  const [qrDecodeError, setQrDecodeError] = useState<string | null>(null);

  // Adaptive Security Preferences State
  const currentPrefs = ledger.securityPreferences ?? DEFAULT_SECURITY_PREFERENCES;
  const [nightStart, setNightStart] = useState(
    String(currentPrefs.nightWindowStartHour)
  );
  const [nightEnd, setNightEnd] = useState(
    String(currentPrefs.nightWindowEndHour)
  );
  const [nightThresholdStr, setNightThresholdStr] = useState(
    String(paiseToRupees(currentPrefs.nightTransactionThresholdPaise))
  );
  const [largeThresholdStr, setLargeThresholdStr] = useState(
    String(paiseToRupees(currentPrefs.largeTransactionThresholdPaise))
  );
  const [unknownPayeeStr, setUnknownPayeeStr] = useState(
    String(paiseToRupees(currentPrefs.unknownBeneficiaryThresholdPaise))
  );
  const [rapidCountStr, setRapidCountStr] = useState(
    String(currentPrefs.rapidTransactionCountThreshold)
  );
  const [rapidMinsStr, setRapidMinsStr] = useState(
    String(currentPrefs.rapidTransactionWindowMinutes)
  );
  const [sleepGuardEnabled, setSleepGuardEnabled] = useState(
    currentPrefs.sleepGuardEnabled ?? true
  );
  const [sleepGuardThresholdStr, setSleepGuardThresholdStr] = useState(
    String(
      paiseToRupees(
        currentPrefs.sleepGuardAlertThresholdPaise ??
          currentPrefs.nightTransactionThresholdPaise
      )
    )
  );
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null);

  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);

  // Real Calculated Security Metrics
  const reviewTxns = useMemo(
    () =>
      ledger.transactions.filter(
        (t) =>
          t.riskStatus === "flagged_review" ||
          t.riskStatus === "marked_suspicious"
      ),
    [ledger.transactions]
  );

  const unverifiedCreditsCount = useMemo(
    () =>
      (ledger.inboxItems ?? []).filter(
        (i) =>
          i.direction === "credit" &&
          i.verificationStatus === "pending_verification" &&
          i.resolutionStatus !== "dismissed"
      ).length,
    [ledger.inboxItems]
  );

  const quarantinedMessagesCount = useMemo(
    () =>
      (ledger.inboxItems ?? []).filter(
        (i) =>
          i.resolutionStatus === "security_quarantined" ||
          i.classification === "suspicious_message"
      ).length,
    [ledger.inboxItems]
  );

  // Synthesize Security Alert Centre notifications from ledger, obligations & Safe-to-Spend
  const synthesizedAlerts = useMemo((): SecurityAlertNotification[] => {
    const list: SecurityAlertNotification[] = [
      ...(ledger.securityAlerts ?? []).filter((a) => a.status === "active"),
    ];

    for (const txn of reviewTxns) {
      if (!list.some((a) => a.linkedTransactionId === txn.id)) {
        list.push({
          id: `synth-txn-${txn.id}`,
          category:
            txn.riskTier === "high" || (txn.riskScore ?? 0) >= 70
              ? "high_risk_payment"
              : "unusual_expense",
          severity:
            txn.riskStatus === "marked_suspicious" ? "critical" : "high",
          title: `${txn.merchant} — ${formatINR(txn.amountPaise)}`,
          description:
            txn.riskExplanation ??
            "Flagged by explainable adaptive risk rules for manual verification.",
          createdAtIso: txn.timestampIso,
          linkedTransactionId: txn.id,
          supportingEvidenceCount: txn.supportingEvidenceCount ?? 1,
          status: "active",
          factors: txn.riskFactors ?? [],
        });
      }
    }

    if (breakdown.isShortfall) {
      list.push({
        id: "synth-shortfall",
        category: "low_safe_to_spend",
        severity: "warning",
        title: `Projected Cash Shortfall (${formatINR(breakdown.shortfallAmountPaise)})`,
        description:
          "Remaining essential obligations and virtual savings exceed current eligible liquid balances.",
        createdAtIso: ledger.config.referenceDateIso,
        status: "active",
        factors: ["Negative Safe-to-Spend buffer"],
      });
    }

    for (const ob of ledger.obligations) {
      const rem = ob.allocatedPaise - ob.paidPaise;
      if (rem > 0 && ob.category === "loan_emi") {
        list.push({
          id: `synth-emi-${ob.id}`,
          category: "upcoming_emi_reminder",
          severity: "info",
          title: `Upcoming EMI: ${ob.title} (${formatINR(rem)})`,
          description: `Due ${ob.dueDateIso} — virtually reserved in your Safe-to-Spend calculation.`,
          createdAtIso: ob.dueDateIso,
          status: "active",
          factors: ["Scheduled NACH / EMI commitment"],
        });
      }
    }

    return list;
  }, [ledger.securityAlerts, reviewTxns, breakdown, ledger.obligations, ledger.config.referenceDateIso]);

  const handleRunScamScan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!scamInput.trim() && !scamScreenshot) return;
    setScanningScam(true);
    try {
      const headers: Record<string, string> = {};
      if (workspaceMode === "personal" && getAuthToken) {
        const tok = await getAuthToken();
        if (tok) headers.Authorization = `Bearer ${tok}`;
      }

      let res: Response;
      if (scamScreenshot) {
        const form = new FormData();
        form.set("scope", workspaceMode);
        form.set("messageText", scamInput);
        form.set("screenshot", scamScreenshot);
        res = await fetch("/api/security/scan-message", {
          method: "POST",
          headers,
          body: form,
        });
      } else {
        headers["Content-Type"] = "application/json";
        res = await fetch("/api/security/scan-message", {
          method: "POST",
          headers,
          body: JSON.stringify({
            scope: workspaceMode,
            messageText: scamInput,
          }),
        });
      }

      const data = (await res.json()) as ScamScanResult;
      setScamResult(data);
    } finally {
      setScanningScam(false);
    }
  };

  const handleVerifyFakeCredit = (e: React.FormEvent) => {
    e.preventDefault();
    const report = verifyClaimedIncomingPayment({
      claimedMessageText: fakeCreditInput,
      ledger,
    });
    setFakeCreditReport(report);
  };

  const handleAnalyzeQrText = (
    raw = qrRawInput,
    claim = qrContextClaim
  ) => {
    setQrDecodeError(null);
    setQrAnalysis(
      analyzeUpiQrPayload({
        rawQrText: raw,
        ledger,
        userContextClaim: claim,
      })
    );
  };

  const handleUploadQrImage = async (file: File) => {
    setQrDecodeError(null);
    try {
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(bmp, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeQrFromRgbaPixels(
        imgData.data,
        canvas.width,
        canvas.height
      );
      if (!decoded) {
        setQrDecodeError(
          "Could not decode a QR code from this image. Try uploading a clear QR PNG/JPG."
        );
        return;
      }
      setQrRawInput(decoded);
      handleAnalyzeQrText(decoded, qrContextClaim);
    } catch {
      setQrDecodeError("Failed to read image pixels locally.");
    }
  };

  const handleLoadSampleQrPng = async () => {
    setQrDecodeError(null);
    try {
      const res = await fetch("/samples/sample-high-value-upi-qr.png");
      const blob = await res.blob();
      const file = new File([blob], "sample-high-value-upi-qr.png", {
        type: "image/png",
      });
      await handleUploadQrImage(file);
    } catch {
      setQrDecodeError("Could not load synthetic sample QR PNG.");
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: SecurityPreferences = {
      nightWindowStartHour: Math.min(23, Math.max(0, Number(nightStart) || 23)),
      nightWindowEndHour: Math.min(23, Math.max(0, Number(nightEnd) || 6)),
      nightTransactionThresholdPaise: rupeesToPaise(
        Math.max(100, Number(nightThresholdStr) || 2000)
      ),
      largeTransactionThresholdPaise: rupeesToPaise(
        Math.max(500, Number(largeThresholdStr) || 20000)
      ),
      unknownBeneficiaryThresholdPaise: rupeesToPaise(
        Math.max(100, Number(unknownPayeeStr) || 5000)
      ),
      rapidTransactionCountThreshold: Math.max(
        2,
        Number(rapidCountStr) || 5
      ),
      rapidTransactionWindowMinutes: Math.max(1, Number(rapidMinsStr) || 2),
      sleepGuardEnabled,
      sleepWindowStartHour: Math.min(23, Math.max(0, Number(nightStart) || 23)),
      sleepWindowEndHour: Math.min(23, Math.max(0, Number(nightEnd) || 6)),
      sleepGuardAlertThresholdPaise: rupeesToPaise(
        Math.max(100, Number(sleepGuardThresholdStr) || 1500)
      ),
      updatedAtIso: new Date().toISOString(),
    };
    await onSaveSecurityPreferences(updated);
    setPrefsSavedMsg("Adaptive monitoring preferences updated.");
    window.setTimeout(() => setPrefsSavedMsg(null), 2500);
  };

  const handleExportIncidentSummary = () => {
    const lines = [
      "FINGUARD SHIELD — PERSONAL INCIDENT & RISK REVIEW SUMMARY",
      `Generated At: ${new Date().toISOString()}`,
      "Important: Heuristic & AI indicators for personal documentation. Verify all records in your official bank app.",
      "National Cybercrime Helpline (India): 1930 | Official Portal: https://cybercrime.gov.in/",
      "------------------------------------------------------------",
      `Transactions Requiring Review: ${reviewTxns.length}`,
      `Unverified Incoming Credit Claims: ${unverifiedCreditsCount}`,
      `Quarantined Suspicious Messages: ${quarantinedMessagesCount}`,
      "",
      "ACTIVE SECURITY NOTIFICATIONS:",
      ...synthesizedAlerts.map(
        (a, i) =>
          `${i + 1}. [${a.severity.toUpperCase()}] ${a.title} (${a.createdAtIso})\n   ${a.description}`
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finguard-incident-summary-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [yr, mo] = ledger.config.activeCycleMonth.split("-");
  const activeCycleLabel = `${MONTH_NAMES[mo ?? ""] ?? mo ?? ""} ${yr ?? ""}`.trim();

  return (
    <AppShell
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={activeCycleLabel}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
      onOpenAddTransaction={() => setAddTxnOpen(true)}
      onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
      onResetDemo={onResetDemo}
      workspaceMode={workspaceMode}
      userProfile={userProfile}
      onSignOut={onSignOut}
      initialSection="security"
    >
      <div className="space-y-6 pb-12">
        {/* Header + Incident Export */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#041335] sm:text-2xl">
              <Shield className="h-5 w-5 text-[#007A38]" />
              <span>FinGuard Shield — Proactive Risk &amp; Scam Defense</span>
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
              Explainable anomaly monitoring, Gemini scam detection, fake-credit
              verification, and local UPI QR inspection.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportIncidentSummary}
          >
            <Download className="h-3.5 w-3.5" />
            Export Incident Summary
          </Button>
        </div>

        {/* Real Calculated Security KPIs (Honest Framing — Never Claims 100% Safety) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Transactions to Review
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-700">
              {reviewTxns.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Active Security Alerts
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-red-700">
              {synthesizedAlerts.filter((a) => a.severity === "high" || a.severity === "critical").length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Unverified Credits Held
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-[#041335]">
              {unverifiedCreditsCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Suspicious Messages
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-red-700">
              {quarantinedMessagesCount}
            </p>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 bg-[#F7F9FC] p-3.5">
            <p className="text-[11px] font-medium text-slate-500">
              Data Sync Scope
            </p>
            <p className="mt-1 text-xs font-semibold text-[#041335]">
              Manual, Imports &amp; Inbox
            </p>
            <p className="text-[10px] text-slate-400">
              Advisory only · No live bank lock
            </p>
          </div>
        </div>

        {/* Shield Tool Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: "scam_scanner", label: "AI Scam Message Scanner" },
              { id: "fake_credit", label: "Fake Money-Received Verifier" },
              { id: "qr_guard", label: "UPI QR & Payment Request Guard" },
              {
                id: "alerts_and_prefs",
                label: `Alert Centre & Thresholds (${synthesizedAlerts.length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`shield-tab-${t.id}`}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                activeTab === t.id
                  ? "bg-[#041335] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: GEMINI SCAM MESSAGE & SCREENSHOT SCANNER */}
        {activeTab === "scam_scanner" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <ScanSearch className="h-4 w-4 text-[#007A38]" />
                  <span>Gemini + Deterministic Scam Scanner</span>
                </CardTitle>
                <CardDescription>
                  Analyzes KYC threats, electricity disconnection scams, Digital
                  Arrest coercion, .APK traps, and UPI collect lures. OTPs and
                  PINs are automatically excluded from AI calls.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {SCAM_SAMPLE_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setScamInput(p.text)}
                      className="rounded-md border border-slate-200 bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-medium text-[#041335] hover:bg-slate-100 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handleRunScamScan(e)}
                  className="space-y-3"
                >
                  <textarea
                    rows={4}
                    value={scamInput}
                    onChange={(e) => setScamInput(e.target.value)}
                    data-testid="scam-scanner-textarea"
                    placeholder="Paste suspicious SMS, WhatsApp forward, or email text..."
                    className="w-full rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 text-xs text-[#041335] focus:border-[#007A38] focus:bg-white focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <input
                        ref={scamImageRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        className="hidden"
                        onChange={(e) =>
                          setScamScreenshot(e.target.files?.[0] ?? null)
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => scamImageRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {scamScreenshot
                          ? scamScreenshot.name
                          : "Attach Screenshot (Optional)"}
                      </Button>
                    </div>

                    <Button
                      type="submit"
                      variant="default"
                      size="sm"
                      data-testid="run-scam-scan-btn"
                      disabled={scanningScam}
                    >
                      {scanningScam ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          Analyze Risk
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Structured Risk Assessment
                </CardTitle>
                <CardDescription>
                  Advisory assessment — never automatically clicks or visits
                  suspicious links
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!scamResult ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Click &ldquo;Analyze Risk&rdquo; to inspect indicators,
                    domains, recommended steps, and model uncertainties.
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          scamResult.riskLevel === "critical" ||
                          scamResult.riskLevel === "high"
                            ? "red"
                            : scamResult.riskLevel === "medium"
                              ? "amber"
                              : "emerald"
                        }
                      >
                        Risk Level: {scamResult.riskLevel.toUpperCase()}
                      </Badge>
                      <Badge variant="navy">
                        {scamResult.suspectedScamType.replace(/_/g, " ")}
                      </Badge>
                      <Badge variant="muted">
                        {scamResult.mode === "gemini_live"
                          ? `Live · ${scamResult.modelUsed ?? "gemini-helium"}`
                          : scamResult.mode}
                      </Badge>
                    </div>

                    {scamResult.transparentError && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950">
                        {scamResult.transparentError}
                      </div>
                    )}

                    <p className="font-medium text-[#041335]">
                      {scamResult.explanation}
                    </p>

                    {scamResult.detectedDomains.length > 0 && (
                      <div className="rounded-lg border border-red-200 bg-red-50/50 p-2.5">
                        <p className="font-semibold text-red-800">
                          Detected Domains (Not Visited):
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-red-700">
                          {scamResult.detectedDomains.join(", ")}
                        </p>
                      </div>
                    )}

                    {scamResult.riskIndicators.length > 0 && (
                      <div>
                        <p className="font-semibold text-[#041335]">
                          Contributing Risk Indicators:
                        </p>
                        <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-600">
                          {scamResult.riskIndicators.map((ind, i) => (
                            <li key={i}>{ind}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div>
                      <p className="font-semibold text-[#007A38]">
                        Recommended Actions:
                      </p>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5 text-slate-700">
                        {scamResult.recommendedActions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Limitations: {scamResult.uncertainties.join(" ")}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: FAKE MONEY-RECEIVED VERIFIER */}
        {activeTab === "fake_credit" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Verify Alleged &ldquo;Money Credited&rdquo; Message
                </CardTitle>
                <CardDescription>
                  Protect yourself against fake credit SMS screenshots asking you
                  to &ldquo;return money sent by mistake&rdquo;
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleVerifyFakeCredit} className="space-y-3">
                  <textarea
                    rows={4}
                    value={fakeCreditInput}
                    onChange={(e) => setFakeCreditInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 text-xs text-[#041335]"
                  />
                  <Button type="submit" variant="default" size="sm">
                    Check Against Verified Ledger
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Verification Verdict</CardTitle>
              </CardHeader>
              <CardContent>
                {!fakeCreditReport ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Paste the message claiming you received money and click
                    &ldquo;Check Against Verified Ledger&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div
                      className={cn(
                        "rounded-xl border p-3.5 font-semibold",
                        fakeCreditReport.hasExactVerifiedMatch
                          ? "border-emerald-200 bg-emerald-50 text-[#007A38]"
                          : "border-amber-300 bg-amber-50 text-amber-950"
                      )}
                    >
                      {fakeCreditReport.verdictBanner}
                    </div>

                    <p className="text-slate-600">
                      Claimed Amount:{" "}
                      <strong className="font-mono text-[#041335]">
                        {formatINR(fakeCreditReport.claimedAmountPaise)}
                      </strong>
                      {fakeCreditReport.hasRefundUrgencyPressure && (
                        <Badge variant="red" className="ml-2 text-[10px]">
                          Urgent Refund Pressure Detected
                        </Badge>
                      )}
                    </p>

                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {fakeCreditReport.guidanceSteps.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>

                    <p className="text-[11px] text-slate-400">
                      {fakeCreditReport.dataFreshnessNote}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 3: LOCAL UPI QR & PAYMENT REQUEST GUARD */}
        {activeTab === "qr_guard" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <QrCode className="h-4 w-4 text-[#007A38]" />
                  <span>Local UPI QR Decoder &amp; Affordability Check</span>
                </CardTitle>
                <CardDescription>
                  Upload a QR code image (decoded locally via jsQR) or inspect a
                  UPI URI without ever opening a payment app
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={qrInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadQrImage(f);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => qrInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload QR Image
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="load-sample-qr-btn"
                    onClick={() => void handleLoadSampleQrPng()}
                  >
                    Load Fictional ₹28,500 QR Sample
                  </Button>
                </div>

                {qrDecodeError && (
                  <p className="text-red-600 font-medium">{qrDecodeError}</p>
                )}

                <div>
                  <label className="mb-1 block font-medium text-[#041335]">
                    Decoded UPI Payload (Read/Inspect Only)
                  </label>
                  <Input
                    value={qrRawInput}
                    onChange={(e) => setQrRawInput(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F7F9FC] p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      qrContextClaim === "someone_said_scan_to_receive_money"
                    }
                    onChange={(e) => {
                      const next = e.target.checked
                        ? "someone_said_scan_to_receive_money"
                        : "paying_merchant";
                      setQrContextClaim(next);
                      handleAnalyzeQrText(qrRawInput, next);
                    }}
                    className="accent-[#007A38]"
                  />
                  <span className="font-medium text-[#041335]">
                    Someone told me to scan this QR code to &ldquo;receive
                    money / refund&rdquo;
                  </span>
                </label>

                <Button
                  type="button"
                  variant="navy"
                  size="sm"
                  onClick={() => handleAnalyzeQrText()}
                >
                  Inspect Payment Details Safely
                </Button>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Decoded QR Safety &amp; Safe-to-Spend Impact
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!qrAnalysis ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Upload a QR image or click &ldquo;Load Fictional ₹28,500 QR
                    Sample&rdquo; to inspect its payment payload safely.
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC] p-3.5">
                      <div>
                        <p className="text-[11px] text-slate-500">Payee Name</p>
                        <p className="font-semibold text-[#041335]">
                          {qrAnalysis.payeeName ?? "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          Payee UPI ID
                        </p>
                        <p className="font-mono font-semibold text-[#041335]">
                          {qrAnalysis.payeeUpiId ?? "Not provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          Requested Amount
                        </p>
                        <p className="font-mono text-sm font-bold text-[#041335]">
                          {qrAnalysis.requestedAmountPaise
                            ? formatINR(qrAnalysis.requestedAmountPaise)
                            : "Open Amount"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          Post-Payment Safe-to-Spend
                        </p>
                        <p
                          className={cn(
                            "font-mono text-sm font-bold",
                            (qrAnalysis.projectedSafeToSpendAfterPaise ?? 0) < 0
                              ? "text-red-700"
                              : "text-[#007A38]"
                          )}
                        >
                          {qrAnalysis.projectedSafeToSpendAfterPaise !==
                          undefined
                            ? formatINR(
                                qrAnalysis.projectedSafeToSpendAfterPaise
                              )
                            : formatINR(qrAnalysis.safeToSpendPaise)}
                        </p>
                      </div>
                    </div>

                    {qrAnalysis.warnings.map((w, i) => (
                      <div
                        key={i}
                        className={cn(
                          "flex items-start gap-2 rounded-lg border p-3",
                          qrAnalysis.riskTier === "high"
                            ? "border-red-300 bg-red-50 text-red-900"
                            : "border-amber-300 bg-amber-50 text-amber-950"
                        )}
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}

                    <p className="text-[11px] text-slate-400">
                      {qrAnalysis.limitationsNote}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 4: SECURITY ALERT CENTRE, THRESHOLDS & CYBERCRIME HELP */}
        {activeTab === "alerts_and_prefs" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">
                    Security Alert Notification Centre
                  </CardTitle>
                  <CardDescription>
                    Review unusual expenses, night-window debits, unverified
                    credits, and upcoming EMIs
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {synthesizedAlerts.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No active security notifications right now.
                    </p>
                  ) : (
                    synthesizedAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="rounded-xl border border-slate-200/90 bg-white p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  alert.severity === "critical" ||
                                  alert.severity === "high"
                                    ? "red"
                                    : alert.severity === "warning"
                                      ? "amber"
                                      : "emerald"
                                }
                                className="text-[10px]"
                              >
                                {alert.severity.toUpperCase()}
                              </Badge>
                              <span className="font-semibold text-[#041335]">
                                {alert.title}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-600">
                              {alert.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {alert.linkedTransactionId && (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    void onReviewTransactionRisk(
                                      alert.linkedTransactionId!,
                                      "confirmed_safe"
                                    )
                                  }
                                  className="h-7 text-[11px]"
                                >
                                  <Check className="h-3 w-3 text-[#007A38]" />
                                  Recognize
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    void onReviewTransactionRisk(
                                      alert.linkedTransactionId!,
                                      "marked_suspicious"
                                    )
                                  }
                                  className="h-7 text-[11px] border-red-200 text-red-700"
                                >
                                  Suspicious
                                </Button>
                              </>
                            )}
                            {!alert.id.startsWith("synth-") && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onResolveSecurityAlert(
                                    alert.id,
                                    "dismissed"
                                  )
                                }
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Editable Security Monitoring Defaults */}
              <Card className="lg:col-span-5">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <SlidersHorizontal className="h-4 w-4 text-[#007A38]" />
                    <span>Adaptive Monitoring Preferences</span>
                  </CardTitle>
                  <CardDescription>
                    Customize your rule-based alert thresholds (advisory alerts
                    only—does not block bank apps)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={(e) => void handleSavePrefs(e)}
                    className="space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Night Start Hour (0–23)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={23}
                          value={nightStart}
                          onChange={(e) => setNightStart(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Night End Hour (0–23)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={23}
                          value={nightEnd}
                          onChange={(e) => setNightEnd(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Night Alert Threshold (₹)
                        </label>
                        <Input
                          type="number"
                          min={100}
                          value={nightThresholdStr}
                          onChange={(e) => setNightThresholdStr(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Large Payment Threshold (₹)
                        </label>
                        <Input
                          type="number"
                          min={500}
                          value={largeThresholdStr}
                          onChange={(e) => setLargeThresholdStr(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-slate-600">
                          New Payee (₹)
                        </label>
                        <Input
                          type="number"
                          min={100}
                          value={unknownPayeeStr}
                          onChange={(e) => setUnknownPayeeStr(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Rapid Count
                        </label>
                        <Input
                          type="number"
                          min={2}
                          value={rapidCountStr}
                          onChange={(e) => setRapidCountStr(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-600">
                          Within (Mins)
                        </label>
                        <Input
                          type="number"
                          min={1}
                          value={rapidMinsStr}
                          onChange={(e) => setRapidMinsStr(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Sleep Guard Active Monitoring Controls */}
                    <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-semibold text-[#041335] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sleepGuardEnabled}
                            onChange={(e) =>
                              setSleepGuardEnabled(e.target.checked)
                            }
                            data-testid="sleep-guard-toggle"
                            className="h-4 w-4 rounded accent-[#041335]"
                          />
                          <span>Sleep Guard (Sleeping-Hours Alerting)</span>
                        </label>
                        <Badge variant="emerald" className="text-[10px]">
                          Active Monitoring
                        </Badge>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-600">
                          Sleep Guard Alert Threshold (₹)
                        </label>
                        <Input
                          type="number"
                          min={100}
                          value={sleepGuardThresholdStr}
                          onChange={(e) =>
                            setSleepGuardThresholdStr(e.target.value)
                          }
                        />
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-500">
                        <strong>Scope disclosure:</strong> Sleep Guard provides
                        instant risk scoring and alerts during your configured
                        sleeping hours. Pre-settlement payment rejection,
                        biometric bank step-up authentication, and account
                        freeze switches require future regulated bank-partner
                        APIs—FinGuard never claims to block external bank or UPI
                        apps.
                      </p>
                    </div>

                    {prefsSavedMsg && (
                      <p className="flex items-center gap-1 font-medium text-[#007A38]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {prefsSavedMsg}
                      </p>
                    )}

                    <Button type="submit" variant="default" size="sm">
                      Save Monitoring Thresholds
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* FCM HTTP v1 Web Push Devices & Privacy-Safe Lock-Screen Preferences */}
            <FcmDevicesPreferencesCard
              workspaceMode={workspaceMode}
              personalDevices={ledger.fcmDevices ?? []}
            />

            {/* Official Emergency Cybercrime Assistance */}
            <Card className="border-[#041335] bg-[#041335] text-white">
              <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#34D399]">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Emergency Financial Fraud Assistance (India)</span>
                  </div>
                  <p className="text-xs text-slate-300">
                    If you suspect unauthorized account access or shared an
                    OTP/UPI PIN: immediately block cards/UPI inside your{" "}
                    <strong className="text-white">
                      official bank mobile app
                    </strong>{" "}
                    (or call the number printed on the back of your physical
                    debit/credit card—never trust search-engine helpline ads),
                    and report immediately to the National Cybercrime Reporting
                    Portal.
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white">
                    <PhoneCall className="h-3.5 w-3.5 text-[#00B44C]" />
                    <span>Dial 1930 (24×7 Helpline)</span>
                  </div>
                  <a
                    href="https://cybercrime.gov.in/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00B44C] px-3.5 py-2 text-xs font-semibold text-[#041335] hover:bg-[#00B44C]/90"
                  >
                    <span>cybercrime.gov.in</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <AddTransactionModal
        open={addTxnOpen}
        onOpenChange={setAddTxnOpen}
        ledger={ledger}
        onSubmitTransaction={(input) => void onAddTransaction(input)}
      />

      <SalaryBudgetEditorModal
        open={budgetEditorOpen}
        onOpenChange={setBudgetEditorOpen}
        ledger={ledger}
        onSave={(update) => void onUpdateSalaryAndBudget(update)}
      />
    </AppShell>
  );
}
