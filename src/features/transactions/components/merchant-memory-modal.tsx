"use client";

import React, { useEffect, useState } from "react";
import { BrainCircuit, Check, Sparkles, Trash2 } from "lucide-react";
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
  SPENDING_PURPOSE_LABELS,
} from "@/features/finance/constants";
import type {
  DetailedTransactionCategory,
  MerchantMemoryRule,
  SpendingPurpose,
  Transaction,
} from "@/features/finance/types";
import { normalizeMerchantKey } from "../engine/merchant-normalization";
import { cn } from "@/lib/utils";

interface MerchantMemoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seedTransaction?: Transaction | null;
  merchantRules: MerchantMemoryRule[];
  onSaveTransactionCategoryOnly: (
    transactionId: string,
    detailedCategory: DetailedTransactionCategory,
    spendingPurpose: SpendingPurpose
  ) => void | Promise<void>;
  onSaveMerchantRule: (
    rule: MerchantMemoryRule,
    applyToExisting: boolean
  ) => void | Promise<void>;
  onDeleteMerchantRule: (ruleId: string) => void | Promise<void>;
}

const QUICK_INTENT_OPTIONS: {
  label: string;
  category: DetailedTransactionCategory;
  purpose: SpendingPurpose;
}[] = [
  { label: "Tea & Snacks", category: "tea_snacks", purpose: "discretionary" },
  { label: "Breakfast", category: "breakfast", purpose: "essential" },
  { label: "College Canteen", category: "canteen", purpose: "essential" },
  { label: "Groceries", category: "groceries", purpose: "essential" },
  { label: "Food Delivery", category: "food_delivery", purpose: "discretionary" },
  { label: "Transportation", category: "transportation", purpose: "essential" },
  { label: "Business Expense", category: "other", purpose: "business" },
  { label: "Other", category: "other", purpose: "discretionary" },
];

export function MerchantMemoryModal({
  open,
  onOpenChange,
  seedTransaction,
  merchantRules,
  onSaveTransactionCategoryOnly,
  onSaveMerchantRule,
  onDeleteMerchantRule,
}: MerchantMemoryModalProps) {
  const [merchantPattern, setMerchantPattern] = useState("");
  const [displayLabel, setDisplayLabel] = useState("");
  const [detailedCategory, setDetailedCategory] =
    useState<DetailedTransactionCategory>("tea_snacks");
  const [spendingPurpose, setSpendingPurpose] =
    useState<SpendingPurpose>("discretionary");
  const [rememberForFuture, setRememberForFuture] = useState(true);
  const [applyToExisting, setApplyToExisting] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (seedTransaction) {
      const norm =
        seedTransaction.normalizedMerchant ||
        normalizeMerchantKey(seedTransaction.merchant);
      setMerchantPattern(norm || seedTransaction.merchant);
      setDisplayLabel(seedTransaction.merchant);
      setDetailedCategory(
        seedTransaction.detailedCategory &&
          seedTransaction.detailedCategory !== "other"
          ? seedTransaction.detailedCategory
          : "tea_snacks"
      );
      setSpendingPurpose(
        seedTransaction.spendingPurpose &&
          seedTransaction.spendingPurpose !== "unknown"
          ? seedTransaction.spendingPurpose
          : "discretionary"
      );
      setRememberForFuture(true);
    } else {
      setMerchantPattern("");
      setDisplayLabel("");
      setDetailedCategory("tea_snacks");
      setSpendingPurpose("discretionary");
      setRememberForFuture(true);
    }
  }, [seedTransaction, open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchantPattern.trim() && !seedTransaction) return;

    setSaving(true);
    try {
      if (rememberForFuture && merchantPattern.trim()) {
        const nowIso = new Date().toISOString();
        const cleanPattern = normalizeMerchantKey(merchantPattern);
        const existing = merchantRules.find(
          (r) => r.merchantPattern.toLowerCase() === cleanPattern.toLowerCase()
        );
        const rule: MerchantMemoryRule = {
          id:
            existing?.id ??
            `mrule-${cleanPattern.replace(/\s+/g, "-").slice(0, 28)}-${Date.now().toString(36)}`,
          merchantPattern: cleanPattern || merchantPattern.trim().toLowerCase(),
          displayLabel: displayLabel.trim() || merchantPattern.trim(),
          detailedCategory,
          spendingPurpose,
          enabled: true,
          createdAtIso: existing?.createdAtIso ?? nowIso,
          updatedAtIso: nowIso,
        };
        await onSaveMerchantRule(rule, applyToExisting);
      } else if (seedTransaction) {
        await onSaveTransactionCategoryOnly(
          seedTransaction.id,
          detailedCategory,
          spendingPurpose
        );
      }
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: MerchantMemoryRule) => {
    await onSaveMerchantRule(
      {
        ...rule,
        enabled: !rule.enabled,
        updatedAtIso: new Date().toISOString(),
      },
      false
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#041335]">
            <BrainCircuit className="h-4 w-4 text-[#007A38]" />
            <span>
              {seedTransaction
                ? `What was "${seedTransaction.merchant}" for?`
                : "Personalized Merchant Memory"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Teach FinGuard what generic Indian UPI or bank narrations represent
            (for example, daily tea, breakfast, or a college canteen). Your rules
            remain private to your account.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSave(e)} className="mt-3 space-y-4">
          {/* Quick 1-Click Intent Pills */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#041335]">
              Quick Classification Options:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_INTENT_OPTIONS.map((opt) => {
                const active =
                  detailedCategory === opt.category &&
                  spendingPurpose === opt.purpose;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setDetailedCategory(opt.category);
                      setSpendingPurpose(opt.purpose);
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-[#007A38] bg-[#00B44C]/12 text-[#007A38]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Merchant Match Pattern
              </label>
              <Input
                value={merchantPattern}
                onChange={(e) => setMerchantPattern(e.target.value)}
                placeholder="e.g., ramesh enterprises"
                required={!seedTransaction || rememberForFuture}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Friendly Display Label
              </label>
              <Input
                value={displayLabel}
                onChange={(e) => setDisplayLabel(e.target.value)}
                placeholder="e.g., Ramesh Tea Corner"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Detailed Category (32 Categories)
              </label>
              <SelectNative
                value={detailedCategory}
                onChange={(e) =>
                  setDetailedCategory(
                    e.target.value as DetailedTransactionCategory
                  )
                }
              >
                {Object.entries(DETAILED_CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Spending Purpose
              </label>
              <SelectNative
                value={spendingPurpose}
                onChange={(e) =>
                  setSpendingPurpose(e.target.value as SpendingPurpose)
                }
              >
                {Object.entries(SPENDING_PURPOSE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </SelectNative>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3.5 text-xs">
            <label className="flex items-center gap-2 font-medium text-[#041335] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberForFuture}
                onChange={(e) => setRememberForFuture(e.target.checked)}
                className="accent-[#007A38]"
              />
              <span>Remember this merchant for future transactions</span>
            </label>
            {rememberForFuture && (
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToExisting}
                  onChange={(e) => setApplyToExisting(e.target.checked)}
                  className="accent-[#007A38]"
                />
                <span>
                  Also update existing matching transactions in my ledger
                </span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="default" disabled={saving}>
              <Check className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? "Saving..."
                  : rememberForFuture
                    ? "Save Rule & Apply"
                    : "Update This Transaction"}
              </span>
            </Button>
          </div>
        </form>

        {/* Saved Rules Management */}
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Merchant Rules ({merchantRules.length})
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#007A38]">
              <Sparkles className="h-3 w-3" />
              Private to your workspace
            </span>
          </div>

          {merchantRules.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No custom merchant rules saved yet. Classify any transaction above
              to build your personal merchant memory.
            </p>
          ) : (
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {merchantRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#041335]">
                      {rule.displayLabel}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                      ({rule.merchantPattern})
                    </span>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      <Badge variant="emerald" className="text-[10px]">
                        {DETAILED_CATEGORY_LABELS[rule.detailedCategory]}
                      </Badge>
                      <Badge variant="muted" className="text-[10px]">
                        {SPENDING_PURPOSE_LABELS[rule.spendingPurpose]}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleRule(rule)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer",
                        rule.enabled
                          ? "border-emerald-200 bg-emerald-50 text-[#007A38]"
                          : "border-slate-200 bg-slate-100 text-slate-500"
                      )}
                    >
                      {rule.enabled ? "Enabled" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMerchantRule(rule.id)}
                      aria-label={`Delete rule ${rule.displayLabel}`}
                      className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
