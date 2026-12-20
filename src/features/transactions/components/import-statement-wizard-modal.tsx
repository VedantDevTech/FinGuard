"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Loader2,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, SelectNative } from "@/components/ui/input";
import {
  DETAILED_CATEGORY_LABELS,
  PAYMENT_MODE_LABELS,
  SPENDING_PURPOSE_LABELS,
} from "@/features/finance/constants";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/features/finance/currency";
import type {
  DetailedTransactionCategory,
  FinancialLedgerState,
  MerchantMemoryRule,
  SpendingPurpose,
} from "@/features/finance/types";
import { normalizeMerchantKey } from "../engine/merchant-normalization";
import {
  computeImportReviewMetrics,
  evaluateDuplicateAndRiskSignals,
} from "../engine/reconciliation-and-risk";
import { parseCsvStatementText } from "../engine/statement-parser";
import type {
  BalanceReconciliationMode,
  ParsedStatementResult,
  StagedImportTransaction,
} from "../types";
import { cn } from "@/lib/utils";

interface ImportStatementWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: "statement" | "receipt";
  workspaceScope: "demo" | "personal";
  ledger: FinancialLedgerState;
  getAuthToken?: () => Promise<string | null>;
  onCommitImport: (params: {
    approvedRows: StagedImportTransaction[];
    targetAccountOrCardId: string;
    reconciliationMode: BalanceReconciliationMode;
    fileName: string;
    sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
  }) => Promise<void> | void;
  onSaveMerchantRule?: (
    rule: MerchantMemoryRule,
    applyToExisting?: boolean
  ) => Promise<void> | void;
}

const SYNTHETIC_SAMPLE_FILES: {
  id: string;
  label: string;
  sublabel: string;
  url: string;
  fileName: string;
  mimeType: string;
  isCreditCard?: boolean;
}[] = [
  {
    id: "hdfc-csv",
    label: "HDFC Bank Statement (100 Rows CSV)",
    sublabel: "Fictional · Salary, Rent, EMI, Tea, Midnight Alert",
    url: "/samples/hdfc-bank-statement-sample.csv",
    fileName: "hdfc-bank-statement-sample.csv",
    mimeType: "text/csv",
  },
  {
    id: "sbi-csv",
    label: "SBI Bank Statement (CSV)",
    sublabel: "Fictional · DD MMM YYYY format · Nov cycle",
    url: "/samples/sbi-bank-statement-sample.csv",
    fileName: "sbi-bank-statement-sample.csv",
    mimeType: "text/csv",
  },
  {
    id: "icici-csv",
    label: "ICICI Bank Statement (CSV)",
    sublabel: "Fictional · Single Amount + CR/DR column",
    url: "/samples/icici-bank-statement-sample.csv",
    fileName: "icici-bank-statement-sample.csv",
    mimeType: "text/csv",
  },
  {
    id: "cc-csv",
    label: "Credit Card Statement (CSV)",
    sublabel: "Fictional · Dining, USD International charge, Refund",
    url: "/samples/credit-card-statement-sample.csv",
    fileName: "credit-card-statement-sample.csv",
    mimeType: "text/csv",
    isCreditCard: true,
  },
  {
    id: "pdf-stmt",
    label: "Synthetic Bank Statement (PDF)",
    sublabel: "Fictional · Multi-line readable statement PDF",
    url: "/samples/synthetic-bank-statement-sample.pdf",
    fileName: "synthetic-bank-statement-sample.pdf",
    mimeType: "application/pdf",
  },
  {
    id: "upi-png",
    label: "Sample UPI Receipt (PNG)",
    sublabel: "Fictional · ₹480 Rameshwaram Cafe receipt image",
    url: "/samples/sample-upi-receipt.png",
    fileName: "sample-upi-receipt.png",
    mimeType: "image/png",
  },
];

const WIZARD_STEPS = [
  { num: 1, title: "Upload" },
  { num: 2, title: "Account" },
  { num: 3, title: "Extract" },
  { num: 4, title: "Review" },
  { num: 5, title: "Reconcile" },
  { num: 6, title: "Commit" },
] as const;

export function ImportStatementWizardModal({
  open,
  onOpenChange,
  initialMode = "statement",
  workspaceScope,
  ledger,
  getAuthToken,
  onCommitImport,
  onSaveMerchantRule,
}: ImportStatementWizardModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bankAccounts = useMemo(
    () => ledger.accounts.filter((a) => a.accountType !== "cash_wallet"),
    [ledger.accounts]
  );

  const defaultTargetId =
    ledger.config.primarySalaryAccountId ||
    bankAccounts[0]?.id ||
    ledger.creditCards[0]?.id ||
    "";

  const [step, setStep] = useState<number>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetAccountOrCardId, setTargetAccountOrCardId] =
    useState<string>(defaultTargetId);
  const [aiConsentGranted, setAiConsentGranted] = useState<boolean>(
    initialMode === "receipt"
  );
  const [extracting, setExtracting] = useState(false);
  const [runningAiCategorize, setRunningAiCategorize] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [parsedResult, setParsedResult] =
    useState<ParsedStatementResult | null>(null);
  const [stagedRows, setStagedRows] = useState<StagedImportTransaction[]>([]);
  const [reconciliationMode, setReconciliationMode] =
    useState<BalanceReconciliationMode>("historical_already_reflected");
  const [reviewFilter, setReviewFilter] = useState<
    "all" | "duplicates" | "uncertain" | "risk"
  >("all");

  const resetWizardState = () => {
    setStep(1);
    setSelectedFile(null);
    setParsedResult(null);
    setStagedRows([]);
    setErrorBanner(null);
    setReconciliationMode("historical_already_reflected");
    setReviewFilter("all");
  };

  const handleCloseCancel = () => {
    // Canceling an import leaves financial data completely unchanged
    resetWizardState();
    onOpenChange(false);
  };

  const isTargetCreditCard = useMemo(
    () => ledger.creditCards.some((c) => c.id === targetAccountOrCardId),
    [ledger.creditCards, targetAccountOrCardId]
  );

  const handleFileChosen = (file: File | null, suggestCreditCard = false) => {
    if (!file) return;
    setErrorBanner(null);
    setSelectedFile(file);

    if (suggestCreditCard && ledger.creditCards[0]) {
      setTargetAccountOrCardId(ledger.creditCards[0].id);
    } else if (!targetAccountOrCardId && defaultTargetId) {
      setTargetAccountOrCardId(defaultTargetId);
    }

    const lower = file.name.toLowerCase();
    if (/\.(png|jpe?g|webp)$/.test(lower)) {
      setAiConsentGranted(true);
    }
    setStep(2);
  };

  const handleLoadSyntheticSample = async (
    sample: (typeof SYNTHETIC_SAMPLE_FILES)[number]
  ) => {
    setErrorBanner(null);
    try {
      const res = await fetch(sample.url);
      if (!res.ok) throw new Error("Could not load sample file.");
      const blob = await res.blob();
      const file = new File([blob], sample.fileName, { type: sample.mimeType });
      if (sample.mimeType.startsWith("image/")) {
        setAiConsentGranted(true);
      }
      handleFileChosen(file, Boolean(sample.isCreditCard));
    } catch {
      setErrorBanner("Failed to fetch synthetic sample file from /samples.");
    }
  };

  const runExtraction = async () => {
    if (!selectedFile) return;
    if (!targetAccountOrCardId) {
      setErrorBanner(
        "Please select a destination bank account or credit card first."
      );
      return;
    }

    setErrorBanner(null);
    setExtracting(true);
    try {
      const lower = selectedFile.name.toLowerCase();
      let rawParsed: ParsedStatementResult;

      if (lower.endsWith(".csv") || selectedFile.type === "text/csv") {
        // 100% deterministic local CSV parsing
        const text = await selectedFile.text();
        rawParsed = parseCsvStatementText({
          csvText: text,
          fileName: selectedFile.name,
          isCreditCardStatement: isTargetCreditCard,
          merchantRules: ledger.merchantRules ?? [],
          obligations: ledger.obligations,
        });
      } else {
        const form = new FormData();
        form.set("file", selectedFile);
        form.set("scope", workspaceScope);
        form.set("aiConsentGranted", aiConsentGranted ? "true" : "false");
        form.set(
          "isCreditCardStatement",
          isTargetCreditCard ? "true" : "false"
        );
        form.set(
          "merchantRulesJson",
          JSON.stringify(ledger.merchantRules ?? [])
        );
        form.set("obligationsJson", JSON.stringify(ledger.obligations));

        const headers: Record<string, string> = {};
        if (workspaceScope === "personal" && getAuthToken) {
          const tok = await getAuthToken();
          if (tok) headers.Authorization = `Bearer ${tok}`;
        }

        const res = await fetch("/api/transactions/extract", {
          method: "POST",
          headers,
          body: form,
        });

        const payload = (await res.json()) as ParsedStatementResult & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            payload.error || "Document extraction failed validation."
          );
        }
        rawParsed = payload;
      }

      const evaluated = evaluateDuplicateAndRiskSignals({
        rows: rawParsed.rows,
        existingTransactions: ledger.transactions,
        targetAccountOrCardId,
        monthlyNetSalaryPaise: ledger.config.monthlyNetSalaryPaise,
      });

      setParsedResult(rawParsed);
      setStagedRows(evaluated);
      setStep(3);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Unable to extract transactions from this file."
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleRunGeminiCategorization = async () => {
    if (!aiConsentGranted) {
      setErrorBanner(
        "Enable the explicit Gemini AI processing consent checkbox first to classify ambiguous rows."
      );
      return;
    }

    const ambiguous = stagedRows
      .filter(
        (r) =>
          r.detailedCategory === "other" ||
          r.spendingPurpose === "unknown" ||
          r.categorizationConfidence < 0.6
      )
      .slice(0, 40);

    if (ambiguous.length === 0) return;

    setRunningAiCategorize(true);
    setErrorBanner(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (workspaceScope === "personal" && getAuthToken) {
        const tok = await getAuthToken();
        if (tok) headers.Authorization = `Bearer ${tok}`;
      }

      const res = await fetch("/api/transactions/categorize", {
        method: "POST",
        headers,
        body: JSON.stringify({
          scope: workspaceScope,
          aiConsentGranted: true,
          items: ambiguous.map((r) => ({
            stagingId: r.stagingId,
            merchant: r.merchant,
            description: r.description,
            direction: r.direction,
            amountRupees: paiseToRupees(r.amountPaise),
            paymentMode: r.paymentMode,
          })),
        }),
      });

      const data = (await res.json()) as {
        results?: {
          stagingId: string;
          detailedCategory: DetailedTransactionCategory;
          spendingPurpose: SpendingPurpose;
          confidence: number;
        }[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Gemini categorization failed.");
      }

      const resultMap = new Map(
        (data.results ?? []).map((item) => [item.stagingId, item])
      );

      setStagedRows((prev) =>
        prev.map((row) => {
          const hit = resultMap.get(row.stagingId);
          if (!hit || hit.confidence < 0.5) return row;
          return {
            ...row,
            detailedCategory: hit.detailedCategory,
            spendingPurpose: hit.spendingPurpose,
            categorizationConfidence: hit.confidence,
            categorizationSource: "gemini_ai",
          };
        })
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Could not complete Gemini categorization."
      );
    } finally {
      setRunningAiCategorize(false);
    }
  };

  const updateStagedRow = (
    stagingId: string,
    updater: (row: StagedImportTransaction) => StagedImportTransaction
  ) => {
    setStagedRows((prev) =>
      prev.map((r) => (r.stagingId === stagingId ? updater(r) : r))
    );
  };

  const handleQuickRememberRuleFromStaging = async (
    row: StagedImportTransaction
  ) => {
    if (!onSaveMerchantRule) return;
    const nowIso = new Date().toISOString();
    const cleanPattern =
      row.normalizedMerchant || normalizeMerchantKey(row.merchant);
    const rule: MerchantMemoryRule = {
      id: `mrule-${cleanPattern.replace(/\s+/g, "-").slice(0, 28)}-${Date.now().toString(36)}`,
      merchantPattern: cleanPattern,
      displayLabel: row.merchant,
      detailedCategory: row.detailedCategory,
      spendingPurpose: row.spendingPurpose,
      enabled: true,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await onSaveMerchantRule(rule, true);

    // Also update all matching rows in the current staged batch!
    setStagedRows((prev) =>
      prev.map((item) => {
        const norm =
          item.normalizedMerchant || normalizeMerchantKey(item.merchant);
        if (norm !== cleanPattern) return item;
        return {
          ...item,
          detailedCategory: row.detailedCategory,
          spendingPurpose: row.spendingPurpose,
          categorizationConfidence: 0.99,
          categorizationSource: "merchant_rule",
        };
      })
    );
  };

  const metrics = useMemo(
    () => computeImportReviewMetrics(stagedRows, reconciliationMode),
    [stagedRows, reconciliationMode]
  );

  const visibleReviewRows = useMemo(() => {
    return stagedRows.filter((r) => {
      if (reviewFilter === "duplicates") return r.duplicateStatus !== "unique";
      if (reviewFilter === "uncertain")
        return (
          r.extractionConfidence < 0.75 ||
          r.categorizationConfidence < 0.6 ||
          r.detailedCategory === "other"
        );
      if (reviewFilter === "risk") return r.riskTier !== "low";
      return true;
    });
  }, [stagedRows, reviewFilter]);

  const handleFinalCommit = async () => {
    if (!parsedResult) return;
    setCommitting(true);
    setErrorBanner(null);
    try {
      const sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt" =
        parsedResult.importSource === "xlsx" ||
        parsedResult.importSource === "pdf" ||
        parsedResult.importSource === "image_receipt"
          ? parsedResult.importSource
          : "csv";

      await onCommitImport({
        approvedRows: stagedRows,
        targetAccountOrCardId,
        reconciliationMode,
        fileName: parsedResult.fileName,
        sourceFormat,
      });
      resetWizardState();
      onOpenChange(false);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Failed to save approved transactions."
      );
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleCloseCancel() : onOpenChange(true))}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[#041335]">
            {initialMode === "receipt"
              ? "Scan Payment Receipt or Screenshot"
              : "Intelligent Statement & Receipt Import Wizard"}
          </DialogTitle>
          <DialogDescription>
            Extract, deduplicate, categorize, and reconcile CSV, Excel, PDF, and
            UPI receipt images before saving a single rupee.
          </DialogDescription>
        </DialogHeader>

        {/* 6-Step Progress Bar */}
        <div className="mt-2 grid grid-cols-6 gap-1.5 border-y border-slate-100 py-2.5">
          {WIZARD_STEPS.map((s) => {
            const active = step === s.num;
            const done = step > s.num;
            return (
              <div
                key={s.num}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium",
                  active
                    ? "bg-[#041335] text-white"
                    : done
                      ? "bg-[#00B44C]/12 text-[#007A38]"
                      : "bg-slate-50 text-slate-400"
                )}
              >
                <span className="font-mono font-bold">{s.num}.</span>
                <span className="truncate">{s.title}</span>
              </div>
            );
          })}
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* STEP 1: UPLOAD OR CHOOSE FICTIONAL SAMPLE */}
        {step === 1 && (
          <div className="mt-4 space-y-5">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0] ?? null;
                handleFileChosen(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-[#F7F9FC] px-6 py-9 text-center transition-colors hover:border-[#007A38] cursor-pointer"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) =>
                  handleFileChosen(e.target.files?.[0] ?? null)
                }
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#041335] text-[#00B44C]">
                <Upload className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#041335]">
                Drop your bank/card statement or UPI receipt here, or click to
                browse
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports Bank &amp; Card CSV, Excel (.xlsx), Statement PDF (up
                to 30 pages), and PNG/JPG/WEBP receipts (max 10 MB)
              </p>
            </div>

            {/* Privacy & Local-Only Option */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiConsentGranted}
                  onChange={(e) => setAiConsentGranted(e.target.checked)}
                  className="mt-0.5 accent-[#007A38]"
                />
                <div>
                  <p className="font-semibold text-[#041335]">
                    Consent to Ephemeral Gemini Multimodal &amp; Categorization
                    AI (Optional for CSV/XLSX)
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    Structured CSV and Excel files are parsed 100%
                    deterministically without AI. Enable this option to scan
                    receipt images, non-tabular PDFs, or classify ambiguous
                    merchants via server-side Gemini. Raw files are never stored.
                  </p>
                </div>
              </label>
            </div>

            {/* Fictional Sample Files for Instant Testing */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Fictional Synthetic Sample Statements &amp; Receipts
                </p>
                <span className="text-[11px] text-slate-400">
                  100% synthetic data for evaluation
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SYNTHETIC_SAMPLE_FILES.map((sample) => (
                  <div
                    key={sample.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#041335]">
                        {sample.label}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {sample.sublabel}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <a
                        href={sample.url}
                        download={sample.fileName}
                        onClick={(e) => e.stopPropagation()}
                        title={`Download ${sample.fileName}`}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleLoadSyntheticSample(sample)}
                        className="text-xs h-7 px-2.5"
                      >
                        Load
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: SELECT MATCHING ACCOUNT OR CREDIT CARD */}
        {step === 2 && selectedFile && (
          <div className="mt-4 space-y-5">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F7F9FC] p-4">
              <div className="flex items-center gap-3">
                {selectedFile.name.endsWith(".pdf") ? (
                  <FileText className="h-6 w-6 text-[#007A38]" />
                ) : /\.(png|jpe?g|webp)$/i.test(selectedFile.name) ? (
                  <ImageIcon className="h-6 w-6 text-[#007A38]" />
                ) : (
                  <FileSpreadsheet className="h-6 w-6 text-[#007A38]" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#041335]">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Processed in
                    memory only
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep(1)}
              >
                Change File
              </Button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
                Select Matching Bank Account or Credit Card
              </label>
              <SelectNative
                value={targetAccountOrCardId}
                onChange={(e) => setTargetAccountOrCardId(e.target.value)}
              >
                {bankAccounts.length > 0 && (
                  <optgroup label="Bank Accounts">
                    {bankAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.institutionName} — {acc.accountLabel} (
                        {acc.maskedAccountNumber}) · Balance{" "}
                        {formatINR(acc.balancePaise)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {ledger.creditCards.length > 0 && (
                  <optgroup label="Credit Cards">
                    {ledger.creditCards.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.issuerName} {cc.cardName} ({cc.maskedCardNumber})
                      </option>
                    ))}
                  </optgroup>
                )}
              </SelectNative>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 text-xs">
              <label className="flex items-center gap-2 font-medium text-[#041335] cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiConsentGranted}
                  onChange={(e) => setAiConsentGranted(e.target.checked)}
                  className="accent-[#007A38]"
                />
                <span>
                  Allow server-side Gemini AI extraction/categorization if
                  needed (no raw statements stored)
                </span>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              <Button
                type="button"
                variant="default"
                disabled={extracting || !targetAccountOrCardId}
                onClick={() => void runExtraction()}
              >
                {extracting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Extracting &amp; Normalizing...
                  </>
                ) : (
                  <>
                    Extract Transactions
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: EXTRACTION & NORMALIZATION OVERVIEW */}
        {step === 3 && parsedResult && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">
                  Transactions Detected
                </p>
                <p className="mt-0.5 text-xl font-bold text-[#041335]">
                  {metrics.totalDetected}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">Income / Credits</p>
                <p className="mt-0.5 text-xl font-bold text-[#007A38]">
                  {metrics.incomeCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">Expense Records</p>
                <p className="mt-0.5 text-xl font-bold text-[#041335]">
                  {metrics.expenseCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">
                  Potential / Exact Duplicates
                </p>
                <p className="mt-0.5 text-xl font-bold text-amber-700">
                  {metrics.confirmedDuplicatesCount +
                    metrics.possibleDuplicatesCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">
                  Low-Confidence / Ambiguous
                </p>
                <p className="mt-0.5 text-xl font-bold text-slate-700">
                  {metrics.lowConfidenceCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">
                  Unusual Transactions
                </p>
                <p className="mt-0.5 text-xl font-bold text-red-700">
                  {metrics.unusualRiskCount}
                </p>
              </div>
            </div>

            {parsedResult.extractionNotes.length > 0 && (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs text-[#007A38]">
                {parsedResult.extractionNotes.join(" ")}
              </div>
            )}

            {parsedResult.skippedMalformedRows.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                <p className="font-semibold">
                  Skipped {parsedResult.skippedMalformedRows.length} non-transaction
                  or malformed row(s) safely:
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {parsedResult.skippedMalformedRows.slice(0, 4).map((sk) => (
                    <li key={sk.rowNumber}>
                      Row {sk.rowNumber}: {sk.reason} ({sk.rawPreview})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {metrics.uncategorizedCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs">
                  <p className="font-semibold text-[#041335]">
                    {metrics.uncategorizedCount} ambiguous merchant record(s)
                    found
                  </p>
                  <p className="text-slate-500">
                    Run redacted Gemini classification or classify &amp; save
                    merchant memory rules in the next step.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={runningAiCategorize}
                  onClick={() => void handleRunGeminiCategorization()}
                >
                  {runningAiCategorize ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007A38]" />
                      Classifying...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-[#007A38]" />
                      Classify Ambiguous with Gemini
                    </>
                  )}
                </Button>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              <Button
                type="button"
                variant="default"
                disabled={stagedRows.length === 0}
                onClick={() => setStep(4)}
              >
                Review &amp; Edit Records
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: INTERACTIVE REVIEW & CORRECTION TABLE */}
        {step === 4 && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: `All (${stagedRows.length})` },
                    {
                      id: "duplicates",
                      label: `Duplicates (${metrics.confirmedDuplicatesCount + metrics.possibleDuplicatesCount})`,
                    },
                    {
                      id: "uncertain",
                      label: `Needs Category (${metrics.lowConfidenceCount})`,
                    },
                    {
                      id: "risk",
                      label: `Unusual (${metrics.unusualRiskCount})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFilter(tab.id)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer",
                      reviewFilter === tab.id
                        ? "bg-[#041335] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <p className="text-xs font-medium text-[#007A38]">
                Selected to import: {metrics.selectedCount} /{" "}
                {metrics.totalDetected}
              </p>
            </div>

            <div className="max-h-[370px] overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#F7F9FC] text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Keep</th>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Merchant &amp; Signals</th>
                    <th className="p-2.5">Amount (₹)</th>
                    <th className="p-2.5">Category &amp; Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {visibleReviewRows.map((row) => (
                    <tr
                      key={row.stagingId}
                      className={cn(
                        !row.includeInImport && "bg-slate-50/70 opacity-65"
                      )}
                    >
                      <td className="p-2.5 align-top">
                        <input
                          type="checkbox"
                          checked={row.includeInImport}
                          onChange={(e) =>
                            updateStagedRow(row.stagingId, (prev) => ({
                              ...prev,
                              includeInImport: e.target.checked,
                            }))
                          }
                          aria-label={`Include ${row.merchant}`}
                          className="mt-1 accent-[#007A38] cursor-pointer"
                        />
                      </td>
                      <td className="p-2.5 align-top">
                        <Input
                          type="date"
                          value={row.transactionDateIso}
                          onChange={(e) =>
                            updateStagedRow(row.stagingId, (prev) => ({
                              ...prev,
                              transactionDateIso: e.target.value,
                            }))
                          }
                          className="h-7 w-32 text-xs px-2"
                        />
                        <p className="mt-1 text-[10px] text-slate-400">
                          {row.hasExplicitTime && row.transactionTime
                            ? `${row.transactionTime} IST`
                            : "Date-only"}
                        </p>
                      </td>
                      <td className="p-2.5 align-top min-w-[210px]">
                        <Input
                          value={row.merchant}
                          onChange={(e) =>
                            updateStagedRow(row.stagingId, (prev) => ({
                              ...prev,
                              merchant: e.target.value,
                              normalizedMerchant: normalizeMerchantKey(
                                e.target.value
                              ),
                            }))
                          }
                          className="h-7 text-xs px-2 font-medium"
                        />
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <Badge variant="muted" className="text-[10px] px-1.5 py-0">
                            {PAYMENT_MODE_LABELS[row.paymentMode]}
                          </Badge>
                          <span className="text-[10px] text-slate-400">
                            {row.sourceRowOrPage}
                          </span>
                          {row.duplicateStatus === "confirmed_duplicate" && (
                            <Badge
                              variant="amber"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Duplicate Skipped
                            </Badge>
                          )}
                          {row.duplicateStatus ===
                            "possible_duplicate_review" && (
                            <Badge
                              variant="amber"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Repeat Same-Day (Verify)
                            </Badge>
                          )}
                          {row.riskTier !== "low" && (
                            <Badge
                              variant="red"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Risk: {row.riskTier === "high" ? "High" : "Review"}
                            </Badge>
                          )}
                          {row.extractionConfidence < 0.75 && (
                            <Badge
                              variant="amber"
                              className="text-[10px] px-1.5 py-0"
                            >
                              Low OCR Conf ({Math.round(row.extractionConfidence * 100)}%)
                            </Badge>
                          )}
                        </div>
                        {row.duplicateReason && (
                          <p className="mt-0.5 text-[10px] text-amber-700">
                            {row.duplicateReason}
                          </p>
                        )}
                        {row.riskFactors.length > 0 && (
                          <p className="mt-0.5 text-[10px] text-red-700">
                            {row.riskFactors.join(" · ")}
                          </p>
                        )}
                      </td>
                      <td className="p-2.5 align-top">
                        <div className="flex items-center gap-1">
                          <span
                            className={cn(
                              "font-mono text-xs font-bold",
                              row.direction === "credit"
                                ? "text-[#007A38]"
                                : "text-[#041335]"
                            )}
                          >
                            {row.direction === "credit" ? "+" : "−"}
                          </span>
                          <Input
                            type="number"
                            min={0.01}
                            step="0.01"
                            value={paiseToRupees(row.amountPaise)}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (Number.isFinite(v) && v > 0) {
                                updateStagedRow(row.stagingId, (prev) => ({
                                  ...prev,
                                  amountPaise: rupeesToPaise(v),
                                }));
                              }
                            }}
                            className="h-7 w-24 text-xs px-2 font-mono"
                          />
                        </div>
                      </td>
                      <td className="p-2.5 align-top space-y-1.5 min-w-[185px]">
                        <SelectNative
                          value={row.detailedCategory}
                          onChange={(e) =>
                            updateStagedRow(row.stagingId, (prev) => ({
                              ...prev,
                              detailedCategory: e.target
                                .value as DetailedTransactionCategory,
                              categorizationSource: "user_confirmed",
                              categorizationConfidence: 1,
                            }))
                          }
                          className="h-7 w-full text-xs py-0"
                        >
                          {Object.entries(DETAILED_CATEGORY_LABELS).map(
                            ([val, label]) => (
                              <option key={val} value={val}>
                                {label}
                              </option>
                            )
                          )}
                        </SelectNative>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <SelectNative
                            value={row.spendingPurpose}
                            onChange={(e) =>
                              updateStagedRow(row.stagingId, (prev) => ({
                                ...prev,
                                spendingPurpose: e.target
                                  .value as SpendingPurpose,
                              }))
                            }
                            className="h-6 min-w-[112px] flex-1 text-[11px] py-0"
                          >
                            {Object.entries(SPENDING_PURPOSE_LABELS).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              )
                            )}
                          </SelectNative>
                          {onSaveMerchantRule && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickRememberRuleFromStaging(row)
                              }
                              title="Remember category for all matching transactions"
                              className="shrink-0 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-[#007A38] hover:bg-emerald-100 cursor-pointer"
                            >
                              Remember
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(3)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              <Button
                type="button"
                variant="default"
                onClick={() => setStep(5)}
              >
                Continue to Reconciliation
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 5: CONFIRM BALANCE RECONCILIATION */}
        {step === 5 && parsedResult && (
          <div className="mt-4 space-y-4">
            {parsedResult.reconciliation.hasRunningBalances && (
              <div
                className={cn(
                  "rounded-xl border p-4 text-xs",
                  parsedResult.reconciliation.isBalanced
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                )}
              >
                <p className="font-semibold flex items-center gap-1.5">
                  {parsedResult.reconciliation.isBalanced ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#007A38]" />
                      Statement Running Balances Verified
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 text-amber-700" />
                      Statement Reconciliation Warning
                    </>
                  )}
                </p>
                <p className="mt-1">
                  {parsedResult.reconciliation.warningMessage ??
                    `Inferred Opening ${formatINR(parsedResult.reconciliation.openingBalancePaise ?? 0)} + Credits ${formatINR(parsedResult.reconciliation.totalCreditsPaise)} − Debits ${formatINR(parsedResult.reconciliation.totalDebitsPaise)} = Closing ${formatINR(parsedResult.reconciliation.closingBalancePaise ?? 0)}.`}
                </p>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#041335]">
                Choose How Imported Transactions Should Affect Your Current
                Balance:
              </p>

              <label
                className={cn(
                  "block rounded-xl border p-4 cursor-pointer transition-colors",
                  reconciliationMode === "historical_already_reflected"
                    ? "border-[#007A38] bg-[#00B44C]/[0.06]"
                    : "border-slate-200 bg-white"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="reconciliationMode"
                    checked={
                      reconciliationMode === "historical_already_reflected"
                    }
                    onChange={() =>
                      setReconciliationMode("historical_already_reflected")
                    }
                    className="mt-0.5 accent-[#007A38]"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#041335]">
                      Historical Statement — Already Included in Current Balance
                      (Recommended)
                    </p>
                    <p className="mt-1 text-slate-600">
                      Imports all {metrics.selectedCount} approved transactions
                      for analytics, search, recurring detection, and risk
                      alerts <strong>without deducting or adding them again</strong>{" "}
                      to your current account balance. Prevents double-counting
                      against balances entered during onboarding.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={cn(
                  "block rounded-xl border p-4 cursor-pointer transition-colors",
                  reconciliationMode === "adjust_current_balance"
                    ? "border-[#007A38] bg-[#00B44C]/[0.06]"
                    : "border-slate-200 bg-white"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="reconciliationMode"
                    checked={reconciliationMode === "adjust_current_balance"}
                    onChange={() =>
                      setReconciliationMode("adjust_current_balance")
                    }
                    className="mt-0.5 accent-[#007A38]"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-[#041335]">
                      New Activity — Apply Net Balance &amp; Obligation Updates
                    </p>
                    <p className="mt-1 text-slate-600">
                      Applies net cashflow (
                      {metrics.selectedCreditsPaise -
                        metrics.selectedDebitsPaise >=
                      0
                        ? "+"
                        : ""}
                      {formatINR(
                        metrics.selectedCreditsPaise -
                          metrics.selectedDebitsPaise
                      )}
                      ) and settles matched unpaid obligations on your live
                      balance and Safe-to-Spend.
                    </p>
                  </div>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(4)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
              <Button
                type="button"
                variant="default"
                onClick={() => setStep(6)}
              >
                Final Confirmation
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 6: SAVE APPROVED TRANSACTIONS */}
        {step === 6 && parsedResult && (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-[#F7F9FC] p-5 space-y-3 text-xs">
              <p className="text-sm font-semibold text-[#041335]">
                Ready to Save {metrics.selectedCount} Approved Transaction(s)
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="text-slate-500">Approved Credits</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#007A38]">
                    +{formatINR(metrics.selectedCreditsPaise)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Approved Debits</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#041335]">
                    −{formatINR(metrics.selectedDebitsPaise)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Duplicates Skipped</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-700">
                    {metrics.confirmedDuplicatesCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Live Balance Adjustment</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#041335]">
                    {metrics.projectedBalanceDeltaPaise === 0
                      ? "₹0 (Historical)"
                      : `${metrics.projectedBalanceDeltaPaise > 0 ? "+" : ""}${formatINR(metrics.projectedBalanceDeltaPaise)}`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(5)}
                  disabled={committing}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseCancel}
                  disabled={committing}
                >
                  Cancel Import
                </Button>
              </div>
              <Button
                type="button"
                variant="default"
                disabled={committing || metrics.selectedCount === 0}
                onClick={() => void handleFinalCommit()}
              >
                {committing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving Batch...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Save {metrics.selectedCount} Transactions
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
