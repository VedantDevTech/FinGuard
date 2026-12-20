"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  FileUp,
  Plus,
  ShieldAlert,
} from "lucide-react";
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
  PAYMENT_MODE_LABELS,
  SPENDING_CATEGORY_LABELS,
} from "@/features/finance/constants";
import { formatINR } from "@/features/finance/currency";
import type {
  BankAccount,
  CreditCard,
  Transaction,
} from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  accounts: BankAccount[];
  creditCards: CreditCard[];
  onOpenAddTransaction: () => void;
  onReviewRisk: (
    txnId: string,
    decision: "confirmed_safe" | "marked_suspicious"
  ) => void;
  transactionsWorkspaceHref?: string;
}

type TxnFilter = "all" | "discretionary" | "obligations" | "transfers" | "flagged";

export function RecentTransactionsCard({
  transactions,
  accounts,
  creditCards,
  onOpenAddTransaction,
  onReviewRisk,
  transactionsWorkspaceHref = "/demo/transactions",
}: RecentTransactionsCardProps) {
  const [filter, setFilter] = useState<TxnFilter>("all");

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const cardMap = useMemo(
    () => new Map(creditCards.map((c) => [c.id, c])),
    [creditCards]
  );

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (filter === "discretionary") return t.classification === "discretionary_want";
      if (filter === "obligations")
        return (
          t.kind === "obligation_payment" || t.kind === "credit_card_repayment"
        );
      if (filter === "transfers")
        return t.kind === "internal_transfer" || t.kind === "atm_withdrawal";
      if (filter === "flagged")
        return (
          t.riskStatus === "flagged_review" ||
          t.riskStatus === "marked_suspicious"
        );
      return true;
    });
  }, [transactions, filter]);

  const resolveAccountBadge = (txn: Transaction): string => {
    if (txn.kind === "internal_transfer") {
      const src = txn.sourceAccountId
        ? accountMap.get(txn.sourceAccountId)?.shortCode
        : "Bank";
      const dst = txn.destinationAccountId
        ? accountMap.get(txn.destinationAccountId)?.shortCode
        : "Bank";
      return `${src ?? "Acct"} → ${dst ?? "Acct"}`;
    }
    if (txn.creditCardId) {
      const cc = cardMap.get(txn.creditCardId);
      return cc ? `${cc.issuerName} CC ${cc.maskedCardNumber}` : "Credit Card";
    }
    if (txn.sourceAccountId) {
      const acc = accountMap.get(txn.sourceAccountId);
      return acc
        ? `${acc.shortCode} ${acc.maskedAccountNumber}`
        : "Bank Account";
    }
    return "Ledger";
  };

  return (
    <Card id="section-transactions" className="h-full flex flex-col">
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recent Transactions &amp; Payment Modes</CardTitle>
            <CardDescription>
              Every recorded rupee with payment rail, source account, and risk verification
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={transactionsWorkspaceHref}>
                <FileUp className="h-3.5 w-3.5 text-[#007A38]" />
                <span>Import &amp; Full Ledger</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={onOpenAddTransaction}
            >
              <Plus className="h-3.5 w-3.5" />
              Record Entry
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All Activity" },
              { id: "discretionary", label: "Discretionary Wants" },
              { id: "obligations", label: "Bills & EMIs" },
              { id: "transfers", label: "Self Transfers & ATM" },
              { id: "flagged", label: "Risk Review" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                filter === tab.id
                  ? "bg-[#0B1528] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No transactions match this filter.
          </p>
        ) : (
          filtered.slice(0, 12).map((txn) => {
            const isInflow = txn.kind === "income" || txn.kind === "refund";
            const isTransfer =
              txn.kind === "internal_transfer" || txn.kind === "atm_withdrawal";
            const isFlagged = txn.riskStatus === "flagged_review";
            const isMarkedSuspicious = txn.riskStatus === "marked_suspicious";

            return (
              <div
                key={txn.id}
                className={cn(
                  "rounded-lg border px-3.5 py-2.5 transition-colors",
                  isMarkedSuspicious
                    ? "border-red-300 bg-red-50/50"
                    : isFlagged
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-slate-200/80 bg-white"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                        isInflow
                          ? "bg-emerald-50 text-emerald-700"
                          : isTransfer
                            ? "bg-blue-50 text-blue-700"
                            : "bg-slate-100 text-slate-700"
                      )}
                    >
                      {isInflow ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : isTransfer ? (
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs sm:text-[13px] font-semibold text-[#0B1528]">
                          {txn.merchant}
                        </p>
                        <Badge variant="muted" className="text-[10px] px-1.5 py-0">
                          {PAYMENT_MODE_LABELS[txn.paymentMode]}
                        </Badge>
                      </div>

                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {SPENDING_CATEGORY_LABELS[txn.category]} ·{" "}
                        {resolveAccountBadge(txn)} ·{" "}
                        {txn.timestampIso.slice(0, 10)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <p
                      className={cn(
                        "text-sm font-bold",
                        isInflow
                          ? "text-emerald-700"
                          : isTransfer
                            ? "text-slate-600"
                            : "text-[#0B1528]"
                      )}
                    >
                      {isInflow
                        ? `+${formatINR(txn.amountPaise)}`
                        : isTransfer
                          ? formatINR(txn.amountPaise)
                          : `−${formatINR(txn.amountPaise)}`}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {isTransfer
                        ? "Neutral Transfer"
                        : txn.kind === "credit_card_repayment"
                          ? "Bill Settlement"
                          : txn.classification === "essential_need"
                            ? "Essential Need"
                            : isInflow
                              ? "Inflow"
                              : "Discretionary"}
                    </p>
                  </div>
                </div>

                {/* Explainable Risk Review Banner */}
                {(isFlagged || isMarkedSuspicious) && (
                  <div className="mt-2.5 flex flex-col gap-2 rounded-md border border-amber-200/80 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2 text-[11px] text-slate-700">
                      {isMarkedSuspicious ? (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      )}
                      <span>
                        <strong>
                          Risk Score {txn.riskScore ?? 50}/100:
                        </strong>{" "}
                        {txn.riskExplanation ?? "Unusual pattern requiring review."}
                      </span>
                    </div>

                    {isFlagged ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => onReviewRisk(txn.id, "confirmed_safe")}
                        >
                          <Check className="h-3 w-3 text-emerald-600" />
                          Confirm Mine
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            onReviewRisk(txn.id, "marked_suspicious")
                          }
                        >
                          Mark Suspicious
                        </Button>
                      </div>
                    ) : (
                      <Badge variant="red">Marked Suspicious</Badge>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
