"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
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
  PAYMENT_MODE_LABELS,
  SPENDING_CATEGORY_LABELS,
} from "@/features/finance/constants";
import { formatINR } from "@/features/finance/currency";
import { applyAddTransaction } from "@/features/finance/engine/ledger-mutations";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import {
  addTransactionInputSchema,
  type AddTransactionInput,
} from "@/features/finance/schemas";
import type {
  FinancialLedgerState,
  PaymentMode,
  SpendingCategory,
} from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface AddTransactionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ledger: FinancialLedgerState;
  onSubmitTransaction: (input: AddTransactionInput) => void;
}

type EntryType = AddTransactionInput["entryType"];

const ENTRY_TYPE_TABS: { id: EntryType; label: string }[] = [
  { id: "discretionary_expense", label: "Discretionary Spend" },
  { id: "pay_obligation", label: "Pay Reserved Bill" },
  { id: "internal_transfer", label: "Self Transfer" },
  { id: "atm_withdrawal", label: "ATM Cash" },
  { id: "income_or_refund", label: "Income / Refund" },
];

const DISCRETIONARY_CATEGORIES: SpendingCategory[] = [
  "dining_cafe",
  "shopping_ecommerce",
  "entertainment",
  "subscriptions",
  "fitness_health",
  "personal_care",
  "travel",
  "other_discretionary",
];

export function AddTransactionModal({
  open,
  onOpenChange,
  ledger,
  onSubmitTransaction,
}: AddTransactionModalProps) {
  const bankAccounts = ledger.accounts.filter(
    (a) => a.accountType !== "cash_wallet"
  );
  const unpaidObligations = ledger.obligations.filter(
    (o) => o.allocatedPaise - o.paidPaise > 0
  );

  const [entryType, setEntryType] = useState<EntryType>("discretionary_expense");
  const [amountStr, setAmountStr] = useState("2000");
  const [merchant, setMerchant] = useState("Third Wave Coffee & Dinner");
  const [description, setDescription] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("UPI");
  const [category, setCategory] = useState<SpendingCategory>("dining_cafe");
  const [sourceAccountId, setSourceAccountId] = useState(
    ledger.config.primarySalaryAccountId
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    bankAccounts.find((a) => !a.isPrimarySalary)?.id ?? "acc-icici-savings"
  );
  const [creditCardId, setCreditCardId] = useState(
    ledger.creditCards[0]?.id ?? "cc-hdfc-millennia"
  );
  const [linkedObligationId, setLinkedObligationId] = useState(
    unpaidObligations[0]?.id ?? "ob-rent"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentSafe = useMemo(() => calculateSafeToSpend(ledger), [ledger]);

  const effectivePaymentMode: PaymentMode =
    entryType === "internal_transfer"
      ? "INTERNAL_TRANSFER"
      : entryType === "atm_withdrawal"
        ? "ATM_WITHDRAWAL"
        : paymentMode;

  const selectableSourceAccounts =
    entryType === "internal_transfer" ||
    entryType === "atm_withdrawal" ||
    entryType === "income_or_refund"
      ? bankAccounts
      : ledger.accounts;

  const draftCandidate = useMemo((): AddTransactionInput | null => {
    const parsedAmount = Number(amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return null;
    return {
      entryType,
      amountRupees: parsedAmount,
      merchant: merchant.trim() || "Demo Entry",
      description,
      paymentMode: effectivePaymentMode,
      category:
        entryType === "income_or_refund"
          ? category === "salary"
            ? "salary"
            : "refund"
          : category,
      sourceAccountId,
      destinationAccountId:
        entryType === "internal_transfer" ? destinationAccountId : undefined,
      creditCardId:
        effectivePaymentMode === "CREDIT_CARD" ? creditCardId : undefined,
      linkedObligationId:
        entryType === "pay_obligation" ? linkedObligationId : undefined,
    };
  }, [
    amountStr,
    category,
    creditCardId,
    description,
    destinationAccountId,
    effectivePaymentMode,
    entryType,
    linkedObligationId,
    merchant,
    sourceAccountId,
  ]);

  const projectedSafe = useMemo(() => {
    if (!draftCandidate) return null;
    const valid = addTransactionInputSchema.safeParse(draftCandidate);
    if (!valid.success) return null;
    try {
      const nextLedger = applyAddTransaction(ledger, valid.data);
      return calculateSafeToSpend(nextLedger);
    } catch {
      return null;
    }
  }, [draftCandidate, ledger]);

  const applyQuickScenario = (
    scenario: "upi_2k" | "pay_rent_25k" | "transfer_5k" | "shortfall_25k"
  ) => {
    setErrorMsg(null);
    if (scenario === "upi_2k") {
      setEntryType("discretionary_expense");
      setAmountStr("2000");
      setMerchant("Rameshwaram Cafe & Dinner");
      setPaymentMode("UPI");
      setCategory("dining_cafe");
      setSourceAccountId(ledger.config.primarySalaryAccountId);
    } else if (scenario === "pay_rent_25k") {
      const rentOb =
        ledger.obligations.find((o) => o.id === "ob-rent") ??
        unpaidObligations[0];
      setEntryType("pay_obligation");
      setLinkedObligationId(rentOb?.id ?? "ob-rent");
      setAmountStr(
        rentOb
          ? String(Math.max(1, (rentOb.allocatedPaise - rentOb.paidPaise) / 100))
          : "25000"
      );
      setMerchant(rentOb?.payeeLabel ?? "Rajesh Sharma (Landlord)");
      setPaymentMode("UPI");
      setSourceAccountId(ledger.config.primarySalaryAccountId);
    } else if (scenario === "transfer_5k") {
      setEntryType("internal_transfer");
      setAmountStr("5000");
      setMerchant("HDFC → ICICI Reserve Transfer");
      setSourceAccountId("acc-hdfc-salary");
      setDestinationAccountId("acc-icici-savings");
    } else if (scenario === "shortfall_25k") {
      setEntryType("discretionary_expense");
      setAmountStr("25000");
      setMerchant("Sony WH-1000XM5 Impulse Purchase");
      setPaymentMode("DEBIT_CARD");
      setCategory("shopping_ecommerce");
      setSourceAccountId(ledger.config.primarySalaryAccountId);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedAmount = Number(amountStr);

    const rawInput = {
      entryType,
      amountRupees: parsedAmount,
      merchant,
      description,
      paymentMode: effectivePaymentMode,
      category:
        entryType === "income_or_refund"
          ? category === "salary"
            ? ("salary" as const)
            : ("refund" as const)
          : category,
      sourceAccountId,
      destinationAccountId:
        entryType === "internal_transfer" ? destinationAccountId : undefined,
      creditCardId:
        effectivePaymentMode === "CREDIT_CARD" ? creditCardId : undefined,
      linkedObligationId:
        entryType === "pay_obligation" ? linkedObligationId : undefined,
    };

    const result = addTransactionInputSchema.safeParse(rawInput);
    if (!result.success) {
      setErrorMsg(result.error.issues[0]?.message ?? "Check transaction fields");
      return;
    }

    onSubmitTransaction(result.data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Record Financial Transaction</DialogTitle>
          <DialogDescription>
            Every entry updates account balances, reservations, and Safe-to-Spend in integer paise immediately.
          </DialogDescription>
        </DialogHeader>

        {/* Quick Demo Scenario Presets */}
        <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
            <Sparkles className="h-3 w-3 text-emerald-600" />
            Quick Demo Scenarios (1-Click Prefill):
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyQuickScenario("upi_2k")}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-400 cursor-pointer"
            >
              ₹2,000 UPI Spend
            </button>
            <button
              type="button"
              onClick={() => applyQuickScenario("pay_rent_25k")}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-400 cursor-pointer"
            >
              Pay ₹25,000 Rent
            </button>
            <button
              type="button"
              onClick={() => applyQuickScenario("transfer_5k")}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-400 cursor-pointer"
            >
              ₹5,000 Self Transfer
            </button>
            <button
              type="button"
              onClick={() => applyQuickScenario("shortfall_25k")}
              className="rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:border-red-400 cursor-pointer"
            >
              ₹25,000 Overspend Test
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Entry Type Selector */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {ENTRY_TYPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setEntryType(tab.id);
                  setErrorMsg(null);
                  if (tab.id === "pay_obligation") {
                    const firstOb = unpaidObligations[0];
                    if (firstOb) {
                      setLinkedObligationId(firstOb.id);
                      setAmountStr(
                        String((firstOb.allocatedPaise - firstOb.paidPaise) / 100)
                      );
                      setMerchant(firstOb.payeeLabel);
                    }
                  } else if (tab.id === "income_or_refund") {
                    setCategory("refund");
                    setPaymentMode("IMPS");
                    setMerchant("Cashback / Merchant Refund");
                  }
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  entryType === tab.id
                    ? "border-emerald-600 bg-emerald-50/80 text-emerald-950"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Amount (₹ INR)
              </label>
              <Input
                type="number"
                step="0.01"
                min="1"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                required
              />
            </div>

            {entryType === "pay_obligation" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Reserved Obligation
                </label>
                <SelectNative
                  value={linkedObligationId}
                  onChange={(e) => {
                    const obId = e.target.value;
                    setLinkedObligationId(obId);
                    const found = ledger.obligations.find((o) => o.id === obId);
                    if (found) {
                      setAmountStr(
                        String(
                          Math.max(0, (found.allocatedPaise - found.paidPaise) / 100)
                        )
                      );
                      setMerchant(found.payeeLabel);
                    }
                  }}
                >
                  {ledger.obligations.map((ob) => (
                    <option key={ob.id} value={ob.id}>
                      {ob.title} ({formatINR(Math.max(0, ob.allocatedPaise - ob.paidPaise))} left)
                    </option>
                  ))}
                </SelectNative>
              </div>
            ) : entryType === "discretionary_expense" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Spending Category
                </label>
                <SelectNative
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as SpendingCategory)
                  }
                >
                  {DISCRETIONARY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {SPENDING_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </SelectNative>
              </div>
            ) : entryType === "income_or_refund" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Inflow Type
                </label>
                <SelectNative
                  value={category === "salary" ? "salary" : "refund"}
                  onChange={(e) =>
                    setCategory(e.target.value as SpendingCategory)
                  }
                >
                  <option value="refund">Refund / Cashback</option>
                  <option value="salary">Salary / Bonus Credit</option>
                </SelectNative>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {entryType === "income_or_refund"
                  ? "Destination Bank Account"
                  : "Source Account"}
              </label>
              <SelectNative
                value={
                  effectivePaymentMode === "CASH"
                    ? ledger.accounts.find((a) => a.accountType === "cash_wallet")
                        ?.id ?? sourceAccountId
                    : sourceAccountId
                }
                disabled={
                  entryType === "discretionary_expense" &&
                  (paymentMode === "CREDIT_CARD" || paymentMode === "CASH")
                }
                onChange={(e) => setSourceAccountId(e.target.value)}
              >
                {selectableSourceAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.institutionName} ({formatINR(acc.balancePaise)})
                  </option>
                ))}
              </SelectNative>
            </div>

            {entryType === "internal_transfer" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Destination Owned Account
                </label>
                <SelectNative
                  value={destinationAccountId}
                  onChange={(e) => setDestinationAccountId(e.target.value)}
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.institutionName} ({formatINR(acc.balancePaise)})
                    </option>
                  ))}
                </SelectNative>
              </div>
            ) : entryType !== "atm_withdrawal" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Mode
                </label>
                <SelectNative
                  value={paymentMode}
                  onChange={(e) =>
                    setPaymentMode(e.target.value as PaymentMode)
                  }
                >
                  {(
                    [
                      "UPI",
                      "UPI_QR",
                      "DEBIT_CARD",
                      ...(entryType === "discretionary_expense"
                        ? (["CREDIT_CARD", "INTERNATIONAL_CARD", "CASH"] as const)
                        : []),
                      "NEFT",
                      "RTGS",
                      "IMPS",
                      "NACH_EMI",
                      "BBPS_UTILITY",
                    ] as PaymentMode[]
                  ).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_MODE_LABELS[m]}
                    </option>
                  ))}
                </SelectNative>
              </div>
            ) : null}
          </div>

          {entryType === "discretionary_expense" &&
            paymentMode === "CREDIT_CARD" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Credit Card (Unbilled spend will be reserved from Safe-to-Spend)
                </label>
                <SelectNative
                  value={creditCardId}
                  onChange={(e) => setCreditCardId(e.target.value)}
                >
                  {ledger.creditCards.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.issuerName} {cc.cardName} ({cc.maskedCardNumber})
                    </option>
                  ))}
                </SelectNative>
              </div>
            )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Merchant / Payee
              </label>
              <Input
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="e.g., Zomato, BESCOM, Rajesh Sharma"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Optional Note
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Dinner with team, monthly rent"
              />
            </div>
          </div>

          {/* Live Deterministic Impact Preview */}
          {projectedSafe && (
            <div
              className={cn(
                "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs",
                projectedSafe.isShortfall
                  ? "border-red-200 bg-red-50 text-red-950"
                  : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
              )}
            >
              <div>
                <p className="font-semibold">Live Safe-to-Spend Impact Preview</p>
                <p className="text-[11px] opacity-80">
                  {projectedSafe.isShortfall
                    ? `Creates a ${formatINR(projectedSafe.shortfallAmountPaise)} projected shortfall!`
                    : `New daily allowance: ${formatINR(projectedSafe.dailySpendingAllowancePaise)}/day`}
                </p>
              </div>
              <div className="flex items-center gap-2 tabular-nums font-bold text-sm">
                <span>{formatINR(currentSafe.safeToSpendPaise)}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                <Badge variant={projectedSafe.isShortfall ? "red" : "emerald"}>
                  {formatINR(projectedSafe.safeToSpendPaise)}
                </Badge>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-red-600">{errorMsg}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="default">
              Confirm &amp; Recalculate
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
