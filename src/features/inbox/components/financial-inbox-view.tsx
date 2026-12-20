"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BrainCircuit,
  Camera,
  CheckCircle2,
  FileUp,
  GitMerge,
  Inbox,
  Layers,
  MessageSquarePlus,
  Plus,
  QrCode,
  ShieldAlert,
  Sparkles,
  Split,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectNative } from "@/components/ui/input";
import type { AuthProfile } from "@/features/auth/auth-context";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import { formatINR } from "@/features/finance/currency";
import type { EditTransactionPatch } from "@/features/finance/engine/ledger-mutations";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type {
  FinancialLedgerState,
  MerchantMemoryRule,
  Transaction,
} from "@/features/finance/types";
import {
  analyzeUpiQrPayload,
  decodeQrFromRgbaPixels,
} from "@/features/security/engine/scam-and-qr-engine";
import { AddTransactionModal } from "@/features/transactions/components/add-transaction-modal";
import { ImportStatementWizardModal } from "@/features/transactions/components/import-statement-wizard-modal";
import { MerchantMemoryModal } from "@/features/transactions/components/merchant-memory-modal";
import type {
  BalanceReconciliationMode,
  StagedImportTransaction,
} from "@/features/transactions/types";
import {
  FICTIONAL_JURY_SCENARIOS,
  type JuryDemoScenario,
} from "../data/jury-scenarios";
import { parseFinancialMessageDeterministic } from "../engine/message-parser";
import type {
  DecodedUpiQrAnalysis,
  FinancialInboxItem,
  InboxSourceKind,
  TransactionVerificationStatus,
} from "../types";
import { cn } from "@/lib/utils";

interface FinancialInboxViewProps {
  workspaceMode: "demo" | "personal";
  ledger: FinancialLedgerState;
  userProfile?: AuthProfile | null;
  getAuthToken?: () => Promise<string | null>;
  onSignOut?: () => void;
  onResetDemo?: () => void;
  onIngestMessage: (params: {
    rawText: string;
    sourceHint?: InboxSourceKind;
    targetAccountId?: string;
  }) => void | Promise<void>;
  onConfirmInboxCredit: (
    inboxItemId: string,
    alreadyIncludedInOnboardingBalance?: boolean
  ) => void | Promise<void>;
  onDismissInboxItem: (inboxItemId: string) => void | Promise<void>;
  onSplitEvidence: (evidenceId: string) => void | Promise<void>;
  onAddTransaction: (input: AddTransactionInput) => void | Promise<void>;
  onEditTransaction: (
    transactionId: string,
    patch: EditTransactionPatch
  ) => void | Promise<void>;
  onImportBatch: (params: {
    approvedRows: StagedImportTransaction[];
    targetAccountOrCardId: string;
    reconciliationMode: BalanceReconciliationMode;
    fileName: string;
    sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
  }) => void | Promise<void>;
  onSaveMerchantRule: (
    rule: MerchantMemoryRule,
    applyToExisting?: boolean
  ) => void | Promise<void>;
  onDeleteMerchantRule: (ruleId: string) => void | Promise<void>;
  onUpdateSalaryAndBudget: (
    update: SalaryBudgetUpdateInput
  ) => void | Promise<void>;
}

type InboxTabId =
  | "all"
  | "money_received"
  | "payments"
  | "bills_emis"
  | "security_alerts"
  | "needs_review";

const INBOX_TABS: { id: InboxTabId; label: string }[] = [
  { id: "all", label: "All Activity" },
  { id: "money_received", label: "Money Received" },
  { id: "payments", label: "Payments" },
  { id: "bills_emis", label: "Bills & EMIs" },
  { id: "security_alerts", label: "Security Alerts" },
  { id: "needs_review", label: "Needs Review" },
];

const SOURCE_LABELS: Record<InboxSourceKind, string> = {
  bank_sms: "Bank SMS",
  transaction_email: "Bank Email",
  upi_notification: "UPI App Alert",
  suspicious_message: "Suspicious Text",
  payment_screenshot: "Screenshot",
  receipt_image: "Receipt Scan",
  qr_image: "UPI QR Scan",
  financial_document: "Document",
  bank_statement: "Statement",
  account_aggregator: "Account Aggregator",
  android_companion: "Android Companion",
  manual_entry: "Manual Entry",
};

const VERIFICATION_BADGE_CONFIG: Record<
  TransactionVerificationStatus,
  { label: string; variant: "emerald" | "amber" | "red" | "navy" | "muted" | "ai" }
> = {
  detected: { label: "Detected", variant: "muted" },
  pending_verification: { label: "Pending Verification", variant: "amber" },
  corroborated: { label: "Corroborated", variant: "emerald" },
  user_confirmed: { label: "User Confirmed", variant: "emerald" },
  bank_confirmed: { label: "Bank Confirmed", variant: "navy" },
  conflicting_evidence: { label: "Conflicting Evidence", variant: "red" },
  reversed: { label: "Reversed", variant: "muted" },
};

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

export function FinancialInboxView({
  workspaceMode,
  ledger,
  userProfile,
  getAuthToken,
  onSignOut,
  onResetDemo,
  onIngestMessage,
  onConfirmInboxCredit,
  onDismissInboxItem,
  onSplitEvidence,
  onAddTransaction,
  onEditTransaction,
  onImportBatch,
  onSaveMerchantRule,
  onDeleteMerchantRule,
  onUpdateSalaryAndBudget,
}: FinancialInboxViewProps) {
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  const bankAccounts = useMemo(
    () => ledger.accounts.filter((a) => a.accountType !== "cash_wallet"),
    [ledger.accounts]
  );

  const [activeTab, setActiveTab] = useState<InboxTabId>("all");
  const [messageInput, setMessageInput] = useState("");
  const [sourceOverride, setSourceOverride] = useState<"auto" | InboxSourceKind>(
    "auto"
  );
  const [targetAccountId, setTargetAccountId] = useState(
    ledger.config.primarySalaryAccountId || bankAccounts[0]?.id || ""
  );
  const [processingMessage, setProcessingMessage] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Modals
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [importInitialMode, setImportInitialMode] = useState<
    "statement" | "receipt"
  >("statement");
  const [merchantModalOpen, setMerchantModalOpen] = useState(false);
  const [seedTxnForRule, setSeedTxnForRule] = useState<Transaction | null>(null);
  const [inspectingTxnId, setInspectingTxnId] = useState<string | null>(null);
  const [qrResultModal, setQrResultModal] =
    useState<DecodedUpiQrAnalysis | null>(null);

  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);

  // Live automatic message-type preview before ingestion
  const liveDetectionPreview = useMemo(() => {
    if (!messageInput.trim()) return null;
    return parseFinancialMessageDeterministic({
      rawText: messageInput,
      sourceHint: sourceOverride === "auto" ? undefined : sourceOverride,
      merchantRules: ledger.merchantRules ?? [],
      obligations: ledger.obligations,
      expectedSalaryPaise: ledger.config.monthlyNetSalaryPaise,
    });
  }, [
    messageInput,
    sourceOverride,
    ledger.merchantRules,
    ledger.obligations,
    ledger.config.monthlyNetSalaryPaise,
  ]);

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;
    setProcessingMessage(true);
    setStatusFeedback(null);
    try {
      await onIngestMessage({
        rawText: messageInput,
        sourceHint: sourceOverride === "auto" ? undefined : sourceOverride,
        targetAccountId: targetAccountId || undefined,
      });
      setMessageInput("");
      setStatusFeedback(
        "Processed into Financial Inbox. Raw SMS/email text was discarded after extracting sanitized metadata."
      );
    } finally {
      setProcessingMessage(false);
    }
  };

  const decodeQrImageFileLocally = async (file: File) => {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decodedText = decodeQrFromRgbaPixels(
      imgData.data,
      canvas.width,
      canvas.height
    );
    if (!decodedText) {
      setStatusFeedback(
        "No readable QR code detected in the uploaded image. Try a clearer QR image."
      );
      return;
    }
    const analysis = analyzeUpiQrPayload({
      rawQrText: decodedText,
      ledger,
    });
    setQrResultModal(analysis);
  };

  const handleRunJuryScenario = async (scenario: JuryDemoScenario) => {
    setStatusFeedback(null);
    if (scenario.kind === "inbox_messages" && scenario.messages) {
      for (const msg of scenario.messages) {
        await onIngestMessage({
          rawText: msg.rawText,
          sourceHint: msg.sourceKind,
          targetAccountId:
            ledger.config.primarySalaryAccountId || bankAccounts[0]?.id,
        });
      }
      setStatusFeedback(
        `Loaded ${scenario.numberLabel}: "${scenario.title}" (${scenario.messages.length} synthetic source message${scenario.messages.length > 1 ? "s" : ""} processed).`
      );
      return;
    }

    if (scenario.kind === "qr_payload" && scenario.qrPayload) {
      const qrAnalysis = analyzeUpiQrPayload({
        rawQrText: scenario.qrPayload,
        ledger,
        userContextClaim: scenario.qrContextClaim,
      });
      setQrResultModal(qrAnalysis);
      return;
    }

    if (scenario.kind === "scam_scan" && scenario.scamMessageText) {
      await onIngestMessage({
        rawText: scenario.scamMessageText,
        sourceHint: "suspicious_message",
      });
      setActiveTab("security_alerts");
      setStatusFeedback(
        `${scenario.numberLabel} quarantined in Security Alerts. Open FinGuard Shield for full Gemini Scam Analysis.`
      );
      return;
    }

    if (scenario.kind === "fake_credit_verify" && scenario.fakeCreditText) {
      await onIngestMessage({
        rawText: scenario.fakeCreditText,
        sourceHint: "bank_sms",
      });
      setActiveTab("needs_review");
      setStatusFeedback(
        `${scenario.numberLabel}: Unverified ₹15,000 refund-pressure claim quarantined—balance unchanged.`
      );
    }
  };

  const inboxItems = useMemo(
    () =>
      (ledger.inboxItems ?? []).filter(
        (i) => i.resolutionStatus !== "dismissed"
      ),
    [ledger.inboxItems]
  );

  const filteredInboxItems = useMemo(() => {
    return inboxItems.filter((item) => {
      if (activeTab === "money_received") {
        return item.direction === "credit";
      }
      if (activeTab === "payments") {
        return (
          item.direction === "debit" &&
          item.classification !== "emi_deduction" &&
          item.classification !== "upcoming_bill" &&
          item.classification !== "credit_card_repayment"
        );
      }
      if (activeTab === "bills_emis") {
        return (
          item.classification === "emi_deduction" ||
          item.classification === "upcoming_bill" ||
          item.classification === "credit_card_repayment" ||
          item.classification === "subscription_renewal" ||
          item.detailedCategory === "rent" ||
          item.detailedCategory === "electricity"
        );
      }
      if (activeTab === "security_alerts") {
        return (
          item.resolutionStatus === "security_quarantined" ||
          item.riskTier !== "low" ||
          item.classification === "suspicious_message"
        );
      }
      if (activeTab === "needs_review") {
        return (
          item.resolutionStatus === "needs_review" ||
          item.resolutionStatus === "pending_credit_confirmation" ||
          item.resolutionStatus === "security_quarantined" ||
          item.verificationStatus === "conflicting_evidence"
        );
      }
      return true;
    });
  }, [inboxItems, activeTab]);

  const inspectedTxn = useMemo(
    () => ledger.transactions.find((t) => t.id === inspectingTxnId) ?? null,
    [ledger.transactions, inspectingTxnId]
  );

  const inspectedEvidenceList = useMemo(
    () =>
      (ledger.transactionEvidence ?? []).filter(
        (ev) => ev.canonicalTransactionId === inspectingTxnId
      ),
    [ledger.transactionEvidence, inspectingTxnId]
  );

  const accountMap = useMemo(
    () => new Map(ledger.accounts.map((a) => [a.id, a])),
    [ledger.accounts]
  );

  const shieldHref = workspaceMode === "demo" ? "/demo/security" : "/security";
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
      initialSection="inbox"
    >
      <div className="space-y-6 pb-12">
        {/* Header & Multi-Source Quick Actions */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#041335] sm:text-2xl">
              Multi-Source Financial Inbox
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
              Reconcile bank SMS, emails, UPI alerts, receipts, QR codes, and
              statements into one canonical ledger without double-counting (
              {formatINR(breakdown.safeToSpendPaise)} safe to spend).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={qrFileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void decodeQrImageFileLocally(f);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setImportInitialMode("receipt");
                setImportWizardOpen(true);
              }}
            >
              <Camera className="h-3.5 w-3.5 text-[#007A38]" />
              Screenshot / Receipt
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => qrFileInputRef.current?.click()}
            >
              <QrCode className="h-3.5 w-3.5 text-[#007A38]" />
              Upload QR Image
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setImportInitialMode("statement");
                setImportWizardOpen(true);
              }}
            >
              <FileUp className="h-3.5 w-3.5 text-[#007A38]" />
              Import Statement
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAddTxnOpen(true)}
            >
              <Plus className="h-3.5 w-3.5 text-[#007A38]" />
              Manual Entry
            </Button>
            <Button type="button" variant="navy" size="sm" asChild>
              <Link href={shieldHref}>
                <ShieldAlert className="h-3.5 w-3.5 text-[#00B44C]" />
                FinGuard Shield
              </Link>
            </Button>
          </div>
        </div>

        {statusFeedback && (
          <div
            role="status"
            className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-[#007A38]"
          >
            <span>{statusFeedback}</span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="rounded p-1 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Elegant Paste SMS / Email / UPI Notification / Suspicious Message Input */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <MessageSquarePlus className="h-4 w-4 text-[#007A38]" />
              <span>
                Paste Bank SMS, Transaction Email, UPI Alert, or Suspicious
                Message
              </span>
            </CardTitle>
            <CardDescription>
              Automatic bank &amp; message-type detection across HDFC, SBI,
              ICICI, Axis, BoB, Kotak, PNB &amp; UPI apps. Raw message bodies are
              never stored permanently.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleIngestSubmit(e)} className="space-y-3">
              <textarea
                rows={3}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                data-testid="inbox-message-textarea"
                placeholder="Paste any bank SMS, debit/credit email, PhonePe/GPay notification, or suspicious KYC/refund message here..."
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 text-xs text-[#041335] placeholder:text-slate-400 focus:border-[#007A38] focus:bg-white focus:outline-none"
              />

              {/* Live Automatic Detection Preview */}
              {liveDetectionPreview && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-[#041335]">
                    Auto-Detected:
                  </span>
                  <Badge variant="navy" className="text-[10px]">
                    {SOURCE_LABELS[liveDetectionPreview.detectedSourceKind]}
                  </Badge>
                  <Badge
                    variant={
                      liveDetectionPreview.classification ===
                      "suspicious_message"
                        ? "red"
                        : liveDetectionPreview.isPromotionalOrNonFinancial
                          ? "muted"
                          : "emerald"
                    }
                    className="text-[10px]"
                  >
                    {liveDetectionPreview.classification.replace(/_/g, " ")}
                  </Badge>
                  {liveDetectionPreview.amountPaise && (
                    <span className="font-mono font-semibold text-[#041335]">
                      {formatINR(liveDetectionPreview.amountPaise)}
                    </span>
                  )}
                  {liveDetectionPreview.institutionName && (
                    <span className="text-slate-500">
                      · {liveDetectionPreview.institutionName}
                    </span>
                  )}
                  {liveDetectionPreview.containsSensitiveOtpOrPin && (
                    <Badge variant="amber" className="text-[10px]">
                      OTP Detected — Excluded from AI
                    </Badge>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <SelectNative
                    value={sourceOverride}
                    onChange={(e) =>
                      setSourceOverride(
                        e.target.value as "auto" | InboxSourceKind
                      )
                    }
                    className="h-8 w-44 text-xs py-0"
                  >
                    <option value="auto">Auto-Detect Source</option>
                    <option value="bank_sms">Bank SMS</option>
                    <option value="transaction_email">Transaction Email</option>
                    <option value="upi_notification">UPI Notification</option>
                    <option value="suspicious_message">Suspicious Message</option>
                  </SelectNative>

                  {bankAccounts.length > 0 && (
                    <SelectNative
                      value={targetAccountId}
                      onChange={(e) => setTargetAccountId(e.target.value)}
                      className="h-8 w-56 text-xs py-0"
                    >
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.institutionName} ({acc.maskedAccountNumber})
                        </option>
                      ))}
                    </SelectNative>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="default"
                  size="sm"
                  data-testid="process-inbox-message-btn"
                  disabled={processingMessage || !messageInput.trim()}
                >
                  <Inbox className="h-3.5 w-3.5" />
                  {processingMessage ? "Processing..." : "Process Into Inbox"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 8 Fictional Jury Demonstration Scenarios (Isolated Demo Mode) */}
        {workspaceMode === "demo" && (
          <Card className="border-[#041335]/15 bg-white">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-[#007A38]" />
                  <span>
                    One-Click Fictional Jury Scenarios (Synthetic Evaluation
                    Suite)
                  </span>
                </CardTitle>
                <Badge variant="muted" className="text-[10px]">
                  100% Fictional Data · Isolated from Personal Accounts
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {FICTIONAL_JURY_SCENARIOS.map((sc) => (
                <div
                  key={sc.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-slate-500">
                        {sc.numberLabel}
                      </span>
                      <Badge variant="emerald" className="text-[10px] px-1.5 py-0">
                        {sc.categoryBadge}
                      </Badge>
                    </div>
                    <p className="mt-1.5 font-semibold text-[#041335]">
                      {sc.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {sc.subtitle}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`run-${sc.id}`}
                    onClick={() => void handleRunJuryScenario(sc)}
                    className="mt-3 h-7 w-full text-xs bg-white"
                  >
                    Run Scenario
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* 6 Required Activity Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {INBOX_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-[#041335] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Inbox Feed */}
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle className="text-sm">
              Processed Multi-Source Records ({filteredInboxItems.length})
            </CardTitle>
            <CardDescription>
              Source channel, verification status, corroboration evidence, and
              ledger reconciliation actions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {filteredInboxItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No inbox items in this tab yet. Paste a bank SMS, email, or UPI
                notification above{workspaceMode === "demo" ? ", or click one of the 8 Jury Scenarios" : ""}.
              </div>
            ) : (
              filteredInboxItems.map((item: FinancialInboxItem) => {
                const linkedTxn = item.linkedTransactionId
                  ? ledger.transactions.find(
                      (t) => t.id === item.linkedTransactionId
                    )
                  : undefined;

                const effectiveVerification =
                  linkedTxn?.verificationStatus ?? item.verificationStatus;
                const verBadge =
                  VERIFICATION_BADGE_CONFIG[effectiveVerification];
                const evidenceCount = linkedTxn?.supportingEvidenceCount ?? 1;
                const acc = item.targetAccountId
                  ? accountMap.get(item.targetAccountId)
                  : undefined;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-xl border p-4 text-xs transition-colors",
                      item.resolutionStatus === "security_quarantined"
                        ? "border-red-300 bg-red-50/40"
                        : item.resolutionStatus === "pending_credit_confirmation"
                          ? "border-amber-300 bg-amber-50/35"
                          : item.resolutionStatus === "discarded_non_financial"
                            ? "border-slate-200 bg-slate-50/70 opacity-80"
                            : "border-slate-200/90 bg-white"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="navy" className="text-[10px]">
                            {SOURCE_LABELS[item.sourceKind]}
                          </Badge>
                          <Badge variant={verBadge.variant} className="text-[10px]">
                            {verBadge.label}
                            {evidenceCount > 1 ? ` (${evidenceCount} sources)` : ""}
                          </Badge>
                          <Badge variant="muted" className="text-[10px]">
                            {item.classification.replace(/_/g, " ")}
                          </Badge>
                          {item.riskTier !== "low" && (
                            <Badge variant="red" className="text-[10px]">
                              Risk: {item.riskTier === "high" ? "High" : "Review"}
                            </Badge>
                          )}
                        </div>

                        <p className="text-sm font-semibold text-[#041335]">
                          {item.merchantOrCounterparty}
                        </p>

                        <p className="text-slate-600">{item.sanitizedSummary}</p>

                        <p className="text-[11px] text-slate-400">
                          {acc
                            ? `${acc.institutionName} (${acc.maskedAccountNumber})`
                            : item.institutionName ?? "Unassigned Account"}
                          {item.transactionDateIso
                            ? ` · ${item.transactionDateIso}`
                            : ""}
                          {item.hasExplicitTime && item.transactionTime
                            ? ` ${item.transactionTime.slice(0, 8)} IST`
                            : " · Date-only / No timestamp"}
                          {item.upiReference
                            ? ` · UPI Ref ${item.upiReference}`
                            : ""}
                        </p>

                        <div className="flex items-start gap-1.5 pt-0.5 text-[11px] font-medium text-[#007A38]">
                          <GitMerge className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{item.reconciliationExplanation}</span>
                        </div>
                      </div>

                      {/* Right Amount & Action Buttons */}
                      <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
                        {item.amountPaise !== undefined && (
                          <p
                            className={cn(
                              "font-mono text-sm font-bold",
                              item.direction === "credit"
                                ? "text-[#007A38]"
                                : "text-[#041335]"
                            )}
                          >
                            {item.direction === "credit" ? "+" : "−"}
                            {formatINR(item.amountPaise)}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.resolutionStatus ===
                            "pending_credit_confirmation" && (
                            <Button
                              type="button"
                              variant="default"
                              size="sm"
                              data-testid={`confirm-credit-${item.id}`}
                              onClick={() =>
                                void onConfirmInboxCredit(item.id, false)
                              }
                              className="h-7 text-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {item.creditSubtype === "salary"
                                ? "Confirm Salary & Cycle"
                                : "Confirm Verified Credit"}
                            </Button>
                          )}

                          {linkedTxn && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setInspectingTxnId(linkedTxn.id)}
                                className="h-7 text-xs"
                              >
                                <Layers className="h-3 w-3 text-[#007A38]" />
                                Evidence ({evidenceCount})
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSeedTxnForRule(linkedTxn);
                                  setMerchantModalOpen(true);
                                }}
                                className="h-7 text-xs"
                              >
                                <BrainCircuit className="h-3 w-3 text-[#007A38]" />
                                Teach
                              </Button>
                            </>
                          )}

                          {item.resolutionStatus === "security_quarantined" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              asChild
                              className="h-7 text-xs border-red-200 text-red-700"
                            >
                              <Link href={shieldHref}>Inspect in Shield</Link>
                            </Button>
                          )}

                          <button
                            type="button"
                            onClick={() => void onDismissInboxItem(item.id)}
                            title="Dismiss inbox item"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Supporting Evidence Inspector & Unmerge Modal */}
      <Dialog
        open={Boolean(inspectedTxn)}
        onOpenChange={(o) => !o && setInspectingTxnId(null)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-[#041335]">
              Supporting Multi-Source Evidence
            </DialogTitle>
            <DialogDescription>
              Canonical transaction:{" "}
              <strong>{inspectedTxn?.merchant}</strong> (
              {inspectedTxn ? formatINR(inspectedTxn.amountPaise) : ""}) —
              counted once in your ledger.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto">
            {inspectedEvidenceList.length === 0 ? (
              <p className="text-xs text-slate-500">
                Single direct ledger entry (no secondary corroborating messages
                attached yet).
              </p>
            ) : (
              inspectedEvidenceList.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="navy" className="text-[10px]">
                        {SOURCE_LABELS[ev.sourceKind]}
                      </Badge>
                      <Badge variant="muted" className="text-[10px]">
                        Reliability: {ev.sourceReliability}
                      </Badge>
                    </div>
                    {inspectedEvidenceList.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void onSplitEvidence(ev.id);
                          setInspectingTxnId(null);
                        }}
                        className="h-6 text-[11px] px-2"
                      >
                        <Split className="h-3 w-3 text-amber-700" />
                        Split as Separate Txn
                      </Button>
                    )}
                  </div>
                  <p className="mt-1.5 text-[#041335]">{ev.sanitizedSummary}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Txn Time:{" "}
                    {ev.hasExplicitTime && ev.extractedTime
                      ? `${ev.extractedDateIso ?? ""} ${ev.extractedTime} IST`
                      : `${ev.extractedDateIso ?? "Date-only"}`}
                    {" · "}Imported: {ev.importedAtIso.slice(0, 19).replace("T", " ")}
                  </p>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Decoded UPI QR Analysis Modal (Never Initiates Payment!) */}
      <Dialog
        open={Boolean(qrResultModal)}
        onOpenChange={(o) => !o && setQrResultModal(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#041335]">
              <QrCode className="h-4 w-4 text-[#007A38]" />
              <span>Local UPI QR Payment Request Inspection</span>
            </DialogTitle>
            <DialogDescription>
              Decoded 100% locally. FinGuard AI never opens payment URLs or
              initiates transfers.
            </DialogDescription>
          </DialogHeader>

          {qrResultModal && (
            <div className="mt-2 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC] p-3.5">
                <div>
                  <p className="text-[11px] text-slate-500">Payee Name</p>
                  <p className="font-semibold text-[#041335]">
                    {qrResultModal.payeeName ?? "Not specified"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Payee UPI ID</p>
                  <p className="font-mono font-semibold text-[#041335]">
                    {qrResultModal.payeeUpiId ?? "Not specified"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Requested Amount</p>
                  <p className="font-mono text-sm font-bold text-[#041335]">
                    {qrResultModal.requestedAmountPaise
                      ? formatINR(qrResultModal.requestedAmountPaise)
                      : "Open / User-entered"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">
                    Your Safe-to-Spend
                  </p>
                  <p className="font-mono text-sm font-bold text-[#007A38]">
                    {formatINR(qrResultModal.safeToSpendPaise)}
                  </p>
                </div>
              </div>

              {qrResultModal.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>{w}</span>
                </div>
              ))}

              <p className="text-[11px] text-slate-400">
                {qrResultModal.limitationsNote}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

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

      <ImportStatementWizardModal
        open={importWizardOpen}
        onOpenChange={setImportWizardOpen}
        initialMode={importInitialMode}
        workspaceScope={workspaceMode}
        ledger={ledger}
        getAuthToken={getAuthToken}
        onCommitImport={onImportBatch}
        onSaveMerchantRule={onSaveMerchantRule}
      />

      <MerchantMemoryModal
        open={merchantModalOpen}
        onOpenChange={setMerchantModalOpen}
        seedTransaction={seedTxnForRule}
        merchantRules={ledger.merchantRules ?? []}
        onSaveTransactionCategoryOnly={(id, det, purp) =>
          onEditTransaction(id, {
            detailedCategory: det,
            spendingPurpose: purp,
          })
        }
        onSaveMerchantRule={onSaveMerchantRule}
        onDeleteMerchantRule={onDeleteMerchantRule}
      />
    </AppShell>
  );
}
