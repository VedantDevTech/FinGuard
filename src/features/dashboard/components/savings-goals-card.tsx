"use client";

import React from "react";
import Link from "next/link";
import { PiggyBank, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SAVINGS_GOAL_CATEGORY_LABELS } from "@/features/finance/constants";
import { formatINR } from "@/features/finance/currency";
import type { SavingsGoal } from "@/features/finance/types";

interface SavingsGoalsCardProps {
  goals: SavingsGoal[];
  protectedSavingsPaise: number;
  monthlySavingsGoalPaise: number;
}

export function SavingsGoalsCard({
  goals,
  protectedSavingsPaise,
  monthlySavingsGoalPaise,
}: SavingsGoalsCardProps) {
  return (
    <Card id="section-savings-goals">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Virtual Savings Reservations &amp; Goals</CardTitle>
          <CardDescription>
            {formatINR(protectedSavingsPaise)} protected reserve · +
            {formatINR(monthlySavingsGoalPaise)}/mo target · Funds stay liquid in
            your bank accounts
          </CardDescription>
        </div>

        <Button asChild variant="outline" size="sm" className="self-start sm:self-auto">
          <Link href="/settings#goals">
            <Plus className="h-3.5 w-3.5 text-[#007A38]" />
            <span>Manage Goals</span>
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        {goals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F7F9FC]/60 p-6 text-center text-xs text-[#64748B]">
            <PiggyBank className="mx-auto h-5 w-5 text-[#007A38]" />
            <p className="mt-2 font-medium text-[#041335]">
              No named savings goals configured yet
            </p>
            <p className="mt-1">
              Add travel, emergency, education, or custom goals in Settings to
              track virtual reservations.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal) => {
              const pct =
                goal.targetAmountPaise > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (goal.existingSavedPaise / goal.targetAmountPaise) * 100
                      )
                    )
                  : 0;

              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-slate-200/90 bg-[#F7F9FC]/55 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs sm:text-sm font-semibold text-[#041335]">
                      {goal.title}
                    </span>
                    <Badge variant="emerald">
                      {SAVINGS_GOAL_CATEGORY_LABELS[goal.category]}
                    </Badge>
                  </div>

                  <div className="flex items-baseline justify-between font-mono-tabular text-xs">
                    <span className="font-semibold text-[#041335]">
                      {formatINR(goal.existingSavedPaise)}
                    </span>
                    <span className="text-[#64748B]">
                      of {formatINR(goal.targetAmountPaise)} ({pct}%)
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      style={{ width: `${Math.max(4, pct)}%` }}
                      className="h-full rounded-full bg-[#00B44C]"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>
                      +{formatINR(goal.monthlyContributionPaise)}/mo virtual
                    </span>
                    <span>Target {goal.targetDateIso}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
