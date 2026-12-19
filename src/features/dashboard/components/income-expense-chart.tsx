"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/features/finance/currency";
import type { MonthlyCashflowPoint } from "@/features/finance/types";

interface IncomeExpenseChartProps {
  data: MonthlyCashflowPoint[];
}

export function IncomeExpenseChart({ data }: IncomeExpenseChartProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const chartData = data.map((point) => ({
    month: point.monthLabel,
    Income: paiseToRupees(point.incomePaise),
    "Essential Needs": paiseToRupees(point.essentialSpendPaise),
    "Discretionary Wants": paiseToRupees(point.discretionarySpendPaise),
  }));

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>3-Month Income vs. Consumption Trend</CardTitle>
        <CardDescription>
          Self-transfers and credit card repayments are excluded to prevent double counting
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 min-h-[270px]">
        {!mounted ? (
          <div className="flex h-[250px] items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">
            Loading cashflow chart...
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#475569", fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tick={{ fill: "#64748B", fontSize: 11 }}
                  tickFormatter={(val: number) =>
                    formatINR(rupeesToPaise(val), { compact: true })
                  }
                />
                <Tooltip
                  cursor={{ fill: "#F1F5F9" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    borderRadius: "8px",
                    fontSize: "12px",
                    boxShadow: "0 4px 12px rgba(11,21,40,0.08)",
                  }}
                  formatter={(value) => {
                    const num = typeof value === "number" ? value : Number(value ?? 0);
                    return formatINR(rupeesToPaise(num));
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Bar
                  dataKey="Income"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="Essential Needs"
                  fill="#0B1528"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="Discretionary Wants"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
