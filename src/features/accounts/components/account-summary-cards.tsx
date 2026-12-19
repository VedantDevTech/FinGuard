"use client";

import React from "react";
import {
  Building2,
  CreditCard as CreditCardIcon,
  FileSpreadsheet,
  Shield,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/features/finance/currency";
import type {
  BankAccount,
  CreditCard,
  DebitCard,
  LoanSummary,
  SafeToSpendBreakdown,
} from "@/features/finance/types";

interface AccountSummaryCardsProps {
  accounts: BankAccount[];
  debitCards: DebitCard[];
  creditCards: CreditCard[];
  loans: LoanSummary[];
  breakdown: SafeToSpendBreakdown;
  cashTrackingEnabled: boolean;
}

export function AccountSummaryCards({
  accounts,
  debitCards,
  creditCards,
  loans,
  breakdown,
  cashTrackingEnabled,
}: AccountSummaryCardsProps) {
  const visibleAccounts = accounts.filter(
    (acc) => acc.accountType !== "cash_wallet" || cashTrackingEnabled
  );
  const debitByAccount = new Map<string, DebitCard>();
  for (const dc of debitCards) {
    debitByAccount.set(dc.linkedAccountId, dc);
  }

  return (
    <section id="section-accounts" className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Accounts, Credit Cards &amp; Liabilities</CardTitle>
            <CardDescription>
              Consolidated view across owned accounts · Masked identifiers · Unused credit limits excluded from Safe-to-Spend
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="navy">
              Total Debt: {formatINR(breakdown.totalDebtPaise)}
            </Badge>
            <Badge variant="muted">
              <Shield className="h-3 w-3 text-emerald-700" />
              RBI AA Consent Architecture Ready (Phase 2)
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Bank & Cash Accounts */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleAccounts.map((acc) => {
              const isCash = acc.accountType === "cash_wallet";
              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/45 p-4 transition-colors hover:bg-white"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1528]">
                        {isCash ? (
                          <Wallet className="h-3.5 w-3.5 text-slate-600" />
                        ) : (
                          <Building2 className="h-3.5 w-3.5 text-emerald-700" />
                        )}
                        {acc.institutionName}
                      </span>

                      {acc.isPrimarySalary ? (
                        <Badge variant="emerald">Salary</Badge>
                      ) : (
                        <Badge variant="muted">
                          {isCash ? "Manual" : "Simulated"}
                        </Badge>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      {acc.accountLabel} · {acc.maskedAccountNumber}
                    </p>
                    {debitByAccount.get(acc.id) && (
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        {debitByAccount.get(acc.id)?.network} Debit{" "}
                        {debitByAccount.get(acc.id)?.maskedCardNumber}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-2 border-t border-slate-200/70 flex items-baseline justify-between">
                    <span className="tabular-nums text-lg font-bold text-[#0B1528]">
                      {formatINR(acc.balancePaise)}
                    </span>
                    {acc.upiHandle && (
                      <span className="truncate text-[10px] text-slate-400 max-w-[115px]">
                        {acc.upiHandle}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Credit Cards & Loan Strip */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {creditCards.map((cc) => {
              const totalDue = cc.statementDuePaise + cc.unbilledSpendsPaise;
              const utilPct =
                cc.creditLimitPaise > 0
                  ? Math.round((totalDue / cc.creditLimitPaise) * 1000) / 10
                  : 0;

              return (
                <div
                  key={cc.id}
                  className="rounded-xl border border-slate-200/90 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1528]">
                      <CreditCardIcon className="h-3.5 w-3.5 text-slate-600" />
                      {cc.issuerName} {cc.cardName}
                    </span>
                    <Badge variant={totalDue > 0 ? "amber" : "emerald"}>
                      {cc.network} {cc.maskedCardNumber}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Total Outstanding
                      </p>
                      <p className="tabular-nums text-base font-bold text-[#0B1528]">
                        {formatINR(totalDue)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">
                        Utilization ({utilPct}%)
                      </p>
                      <p className="tabular-nums text-xs font-medium text-slate-600">
                        Limit {formatINR(cc.creditLimitPaise)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                    <span>
                      Billed: {formatINR(cc.statementDuePaise)} · Unbilled:{" "}
                      {formatINR(cc.unbilledSpendsPaise)}
                    </span>
                    <span>Due {cc.dueDateIso.slice(5)}</span>
                  </div>
                </div>
              );
            })}

            {loans.map((loan) => (
              <div
                key={loan.id}
                className="rounded-xl border border-slate-200/90 bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1528]">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-slate-600" />
                    {loan.lenderName}
                  </span>
                  <Badge variant="navy">{loan.interestRatePercent}% p.a.</Badge>
                </div>

                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      Loan Principal Balance
                    </p>
                    <p className="tabular-nums text-base font-bold text-[#0B1528]">
                      {formatINR(loan.outstandingPrincipalPaise)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Monthly EMI</p>
                    <p className="tabular-nums text-xs font-semibold text-emerald-800">
                      {formatINR(loan.monthlyEmiPaise)}/mo
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                  <span>{loan.loanType}</span>
                  <span>{loan.remainingTenureMonths} mos left</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
