"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CalendarClock,
  Check,
  CreditCard as CreditCardIcon,
  Globe,
  Link2,
  Loader2,
  LogOut,
  PiggyBank,
  Plus,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { FINANCIAL_DATA_SOURCES } from "@/features/inbox/adapters/source-adapters";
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
import { Input, SelectNative } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import {
  OBLIGATION_CATEGORY_LABELS,
  SAVINGS_GOAL_CATEGORY_LABELS,
} from "@/features/finance/constants";
import {
  formatINR,
  paiseToRupees,
  rupeesToPaise,
} from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  BankAccount,
  CreditCard,
  EssentialObligation,
  FinancialLedgerState,
  ObligationCategory,
  SavingsGoal,
  SavingsGoalCategory,
  UserPreferences,
} from "@/features/finance/types";
import {
  getDefaultDueDateIso,
  getOneYearTargetIso,
} from "@/features/onboarding/default-draft";
import { FcmDevicesPreferencesCard } from "@/features/notifications/components/fcm-devices-preferences-card";
import {
  deleteUserBankAccountFromFirestore,
  deleteUserCreditCardFromFirestore,
  deleteUserGoalFromFirestore,
  deleteUserObligationFromFirestore,
  loadUserFinancialWorkspace,
  saveUserProfileAndPreferences,
  updateUserSalaryAndBudgetInFirestore,
  upsertUserBankAccountInFirestore,
  upsertUserCreditCardInFirestore,
  upsertUserGoalInFirestore,
  upsertUserObligationInFirestore,
} from "@/features/persistence/firestore-ledger-service";

export function SettingsView() {
  const router = useRouter();
  const { user, loading: authLoading, signOutUser } = useAuth();

  const [ledger, setLedger] = useState<FinancialLedgerState | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Profile & Income form states
  const [displayName, setDisplayName] = useState("");
  const [city, setCity] = useState("");
  const [monthlySalaryStr, setMonthlySalaryStr] = useState("0");
  const [salaryDayStr, setSalaryDayStr] = useState("1");
  const [nextSalaryDate, setNextSalaryDate] = useState("");
  const [protectedSavingsStr, setProtectedSavingsStr] = useState("0");
  const [monthlyGoalStr, setMonthlyGoalStr] = useState("0");
  const [cashTracking, setCashTracking] = useState(true);

  // Quick-add form states
  const [newBankName, setNewBankName] = useState("HDFC Bank");
  const [newAccLabel, setNewAccLabel] = useState("Savings Account");
  const [newAccLast4, setNewAccLast4] = useState("");
  const [newAccBalanceStr, setNewAccBalanceStr] = useState("");
  const [newAccPrimary, setNewAccPrimary] = useState(false);

  const [newCcIssuer, setNewCcIssuer] = useState("ICICI Bank");
  const [newCcName, setNewCcName] = useState("Cashback Card");
  const [newCcLast4, setNewCcLast4] = useState("");
  const [newCcLimitStr, setNewCcLimitStr] = useState("100000");
  const [newCcDueStr, setNewCcDueStr] = useState("0");

  const [newBillTitle, setNewBillTitle] = useState("");
  const [newBillCat, setNewBillCat] = useState<ObligationCategory>("rent");
  const [newBillAmtStr, setNewBillAmtStr] = useState("");
  const [newBillDate, setNewBillDate] = useState(getDefaultDueDateIso(10));

  const [newGoalTitle, setNewGoalTitle] = useState("");
  const [newGoalCat, setNewGoalCat] =
    useState<SavingsGoalCategory>("emergency_fund");
  const [newGoalTargetStr, setNewGoalTargetStr] = useState("100000");
  const [newGoalSavedStr, setNewGoalSavedStr] = useState("0");
  const [newGoalMonthlyStr, setNewGoalMonthlyStr] = useState("5000");

  const loadSettingsData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const ws = await loadUserFinancialWorkspace(user.uid, user.displayName);
      setLedger(ws.ledger);
      setPreferences(ws.preferences);
      setDisplayName(ws.ledger.config.userDisplayName);
      setCity(ws.ledger.config.city);
      setMonthlySalaryStr(
        String(paiseToRupees(ws.ledger.config.monthlyNetSalaryPaise))
      );
      setSalaryDayStr(String(ws.ledger.config.salaryCreditDay));
      setNextSalaryDate(ws.ledger.config.nextSalaryDateIso);
      setProtectedSavingsStr(
        String(paiseToRupees(ws.ledger.config.protectedSavingsPaise))
      );
      setMonthlyGoalStr(
        String(paiseToRupees(ws.ledger.config.monthlySavingsGoalPaise))
      );
      setCashTracking(ws.ledger.config.cashTrackingEnabled);
    } catch {
      setFeedback({
        tone: "error",
        text: "Unable to load profile settings from Firestore.",
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    void loadSettingsData();
  }, [authLoading, loadSettingsData, router, user]);

  const notify = (tone: "success" | "error", text: string) => {
    setFeedback({ tone, text });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleSaveProfileAndPreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger || !preferences) return;
    setSavingSection("profile");
    try {
      const nextConfig = await saveUserProfileAndPreferences(
        user.uid,
        { displayName, city },
        preferences,
        ledger.config
      );
      setLedger({ ...ledger, config: nextConfig });
      notify("success", "Profile, language, and notification preferences saved.");
    } catch {
      notify("error", "Could not save profile preferences.");
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveSalaryIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger) return;
    setSavingSection("salary");
    try {
      const updated = await updateUserSalaryAndBudgetInFirestore(
        user.uid,
        ledger,
        {
          monthlyNetSalaryRupees: Math.max(0, Number(monthlySalaryStr) || 0),
          salaryCreditDay: Math.min(28, Math.max(1, Number(salaryDayStr) || 1)),
          nextSalaryDateIso: nextSalaryDate,
          protectedSavingsRupees: Math.max(0, Number(protectedSavingsStr) || 0),
          monthlySavingsGoalRupees: Math.max(0, Number(monthlyGoalStr) || 0),
          cashTrackingEnabled: cashTracking,
          obligations: ledger.obligations.map((ob) => ({
            id: ob.id,
            title: ob.title,
            allocatedRupees: paiseToRupees(ob.allocatedPaise),
            paidRupees: paiseToRupees(ob.paidPaise),
            dueDateIso: ob.dueDateIso,
          })),
        }
      );
      setLedger(updated);
      notify("success", "Salary, protected savings, and monthly target updated.");
    } catch {
      notify("error", "Could not update salary settings.");
    } finally {
      setSavingSection(null);
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger) return;
    if (!/^\d{4}$/.test(newAccLast4)) {
      notify("error", "Enter exactly 4 digits for the account ending.");
      return;
    }
    const shortCode =
      newBankName
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 4)
        .toUpperCase() || "BANK";
    const acc: BankAccount = {
      id: `acc-${Date.now().toString(36)}`,
      institutionName: newBankName.trim(),
      shortCode,
      accountLabel: newAccLabel.trim() || "Bank Account",
      maskedAccountNumber: `•••• ${newAccLast4}`,
      ifscMasked: `${shortCode}0••••`,
      accountType: newAccPrimary ? "salary_savings" : "savings",
      isPrimarySalary:
        newAccPrimary ||
        ledger.accounts.filter((a) => a.accountType !== "cash_wallet").length ===
          0,
      isLiquidEligible: true,
      balancePaise: rupeesToPaise(Math.max(0, Number(newAccBalanceStr) || 0)),
      integrationStatus: "manual_ledger",
      accentHex: "#041335",
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    try {
      const res = await upsertUserBankAccountInFirestore(
        user.uid,
        acc,
        ledger.accounts,
        ledger.config
      );
      setLedger({ ...ledger, accounts: res.accounts, config: res.config });
      setNewAccLast4("");
      setNewAccBalanceStr("");
      notify("success", `${acc.institutionName} added to your workspace.`);
    } catch {
      notify("error", "Could not add bank account.");
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!user || !ledger) return;
    try {
      await deleteUserBankAccountFromFirestore(user.uid, accountId);
      setLedger({
        ...ledger,
        accounts: ledger.accounts.filter((a) => a.id !== accountId),
      });
      notify("success", "Bank account removed.");
    } catch {
      notify("error", "Could not remove bank account.");
    }
  };

  const handleAddCreditCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger) return;
    if (!/^\d{4}$/.test(newCcLast4)) {
      notify("error", "Enter exactly 4 digits for the credit card ending.");
      return;
    }
    const card: CreditCard = {
      id: `cc-${Date.now().toString(36)}`,
      issuerName: newCcIssuer.trim(),
      cardName: newCcName.trim() || "Credit Card",
      network: "Visa",
      maskedCardNumber: `•••• ${newCcLast4}`,
      creditLimitPaise: rupeesToPaise(Math.max(0, Number(newCcLimitStr) || 0)),
      statementDuePaise: rupeesToPaise(Math.max(0, Number(newCcDueStr) || 0)),
      unbilledSpendsPaise: 0,
      minimumDuePaise: 0,
      statementDay: 15,
      dueDateIso: getDefaultDueDateIso(25),
      integrationStatus: "manual_ledger",
    };
    try {
      await upsertUserCreditCardInFirestore(user.uid, card);
      setLedger({ ...ledger, creditCards: [...ledger.creditCards, card] });
      setNewCcLast4("");
      setNewCcDueStr("0");
      notify("success", "Credit card added.");
    } catch {
      notify("error", "Could not save credit card.");
    }
  };

  const handleDeleteCreditCard = async (cardId: string) => {
    if (!user || !ledger) return;
    try {
      await deleteUserCreditCardFromFirestore(user.uid, cardId);
      setLedger({
        ...ledger,
        creditCards: ledger.creditCards.filter((c) => c.id !== cardId),
      });
      notify("success", "Credit card removed.");
    } catch {
      notify("error", "Could not remove credit card.");
    }
  };

  const handleAddRecurringBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger || !newBillTitle.trim()) return;
    const amtPaise = rupeesToPaise(Math.max(0, Number(newBillAmtStr) || 0));
    const ob: EssentialObligation = {
      id: `ob-${Date.now().toString(36)}`,
      title: newBillTitle.trim(),
      category: newBillCat,
      allocatedPaise: amtPaise,
      paidPaise: 0,
      dueDateIso: newBillDate,
      isRecurringMonthly: true,
      recurrence: "monthly",
      payeeLabel: newBillTitle.trim(),
    };
    try {
      await upsertUserObligationInFirestore(user.uid, ob);
      setLedger({ ...ledger, obligations: [...ledger.obligations, ob] });
      setNewBillTitle("");
      setNewBillAmtStr("");
      notify("success", "Recurring commitment added.");
    } catch {
      notify("error", "Could not save recurring bill.");
    }
  };

  const handleDeleteBill = async (billId: string) => {
    if (!user || !ledger) return;
    try {
      await deleteUserObligationFromFirestore(user.uid, billId);
      setLedger({
        ...ledger,
        obligations: ledger.obligations.filter((o) => o.id !== billId),
      });
      notify("success", "Recurring expense removed.");
    } catch {
      notify("error", "Could not remove recurring expense.");
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ledger || !newGoalTitle.trim()) return;
    const nowIso = new Date().toISOString();
    const goal: SavingsGoal = {
      id: `goal-${Date.now().toString(36)}`,
      title: newGoalTitle.trim(),
      category: newGoalCat,
      targetAmountPaise: rupeesToPaise(
        Math.max(0, Number(newGoalTargetStr) || 0)
      ),
      existingSavedPaise: rupeesToPaise(
        Math.max(0, Number(newGoalSavedStr) || 0)
      ),
      monthlyContributionPaise: rupeesToPaise(
        Math.max(0, Number(newGoalMonthlyStr) || 0)
      ),
      targetDateIso: getOneYearTargetIso(),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    try {
      await upsertUserGoalInFirestore(user.uid, goal);
      setLedger({ ...ledger, goals: [...(ledger.goals ?? []), goal] });
      setNewGoalTitle("");
      notify("success", "Savings goal added.");
    } catch {
      notify("error", "Could not save goal.");
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (!user || !ledger) return;
    try {
      await deleteUserGoalFromFirestore(user.uid, goalId);
      setLedger({
        ...ledger,
        goals: (ledger.goals ?? []).filter((g) => g.id !== goalId),
      });
      notify("success", "Savings goal removed.");
    } catch {
      notify("error", "Could not remove goal.");
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    router.replace("/login");
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC]">
        <Loader2 className="h-6 w-6 animate-spin text-[#007A38]" />
        <p className="mt-3 text-sm font-medium text-[#041335]">
          Loading account settings...
        </p>
      </div>
    );
  }

  if (!user || !ledger || !preferences) {
    return null;
  }

  const breakdown = calculateSafeToSpend(ledger);
  const bankAccounts = ledger.accounts.filter(
    (a) => a.accountType !== "cash_wallet"
  );

  return (
    <AppShell
      workspaceMode="personal"
      initialSection="settings"
      userProfile={user}
      onSignOut={() => void handleSignOut()}
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={ledger.config.activeCycleMonth}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
    >
      <div className="space-y-6 pb-12">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[#041335]">
              Profile, Accounts &amp; Preferences
            </h2>
            <p className="text-sm text-[#64748B]">
              Manage your personal details, connected ledgers, commitments, and
              virtual savings goals. Live Safe-to-Spend:{" "}
              <strong className="font-mono-tabular text-[#007A38]">
                {formatINR(breakdown.safeToSpendPaise)}
              </strong>
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSignOut()}
          >
            <LogOut className="h-4 w-4 text-red-600" />
            <span>Sign out</span>
          </Button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              feedback.tone === "success"
                ? "border-[#00B44C]/35 bg-[#00B44C]/10 text-[#007A38]"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 1. Personal Information, Language & Notifications */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-[#007A38]" />
              <span>Personal Profile, Language &amp; Notifications</span>
            </CardTitle>
            <CardDescription>
              Authenticated via Google ({user.email ?? "Verified Account"})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleSaveProfileAndPreferences(e)}
              className="space-y-5"
            >
              <div className="flex items-center gap-4">
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-full object-cover ring-2 ring-[#00B44C]/30"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F7F9FC] text-[#007A38] ring-1 ring-slate-200">
                    <User className="h-6 w-6" />
                  </span>
                )}
                <div>
                  <p className="text-sm font-semibold text-[#041335]">
                    {user.displayName}
                  </p>
                  <p className="text-xs text-[#64748B]">{user.email}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Display Name
                  </label>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    City
                  </label>
                  <Input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Bengaluru"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Occupation
                  </label>
                  <Input
                    value={preferences.occupation}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        occupation: e.target.value,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-[#334155]">
                    <Globe className="h-3.5 w-3.5 text-[#007A38]" />
                    <span>Language</span>
                  </label>
                  <SelectNative
                    value={preferences.preferredLanguage}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        preferredLanguage: e.target
                          .value as UserPreferences["preferredLanguage"],
                      })
                    }
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </SelectNative>
                </div>
              </div>

              {/* Notification Toggles */}
              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#041335]">
                  <Bell className="h-3.5 w-3.5 text-[#007A38]" />
                  <span>Alert &amp; Notification Preferences</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      { key: "billReminders", label: "Upcoming bill reminders" },
                      { key: "shortfallAlerts", label: "Shortfall warnings" },
                      {
                        key: "unusualSpendAlerts",
                        label: "Unusual spend flags",
                      },
                      { key: "weeklyDigest", label: "Weekly pacing summary" },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-[#F7F9FC] px-3 py-2 text-xs text-[#041335] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={preferences.notifications[item.key]}
                        onChange={(e) =>
                          setPreferences({
                            ...preferences,
                            notifications: {
                              ...preferences.notifications,
                              [item.key]: e.target.checked,
                            },
                          })
                        }
                        className="rounded accent-[#007A38]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="default"
                  disabled={savingSection === "profile"}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {savingSection === "profile"
                      ? "Saving..."
                      : "Save Profile & Preferences"}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 1B. Firebase Cloud Messaging (HTTP v1), Devices & 9 Granular Triggers */}
        <FcmDevicesPreferencesCard
          workspaceMode="personal"
          personalDevices={ledger.fcmDevices ?? []}
          onPersonalDevicesChange={(nextDevices) =>
            setLedger({ ...ledger, fcmDevices: nextDevices })
          }
          personalPreferences={preferences.notifications}
          onSavePersonalPreferences={async (nextNotifPrefs) => {
            const nextPrefs = {
              ...preferences,
              notifications: nextNotifPrefs,
              updatedAtIso: new Date().toISOString(),
            };
            setPreferences(nextPrefs);
            await saveUserProfileAndPreferences(
              user.uid,
              { displayName, city },
              nextPrefs,
              ledger.config
            );
          }}
        />

        {/* 2. Salary & Savings Protection */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#007A38]" />
              <span>Salary, Protected Reserve &amp; Monthly Target</span>
            </CardTitle>
            <CardDescription>
              Updates recalculate your Safe-to-Spend balance and daily allowance
              immediately
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleSaveSalaryIncome(e)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Monthly Income (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={monthlySalaryStr}
                    onChange={(e) => setMonthlySalaryStr(e.target.value)}
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Salary Day (1–28)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={salaryDayStr}
                    onChange={(e) => setSalaryDayStr(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Next Salary Date
                  </label>
                  <Input
                    type="date"
                    value={nextSalaryDate}
                    onChange={(e) => setNextSalaryDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Protected Savings (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={protectedSavingsStr}
                    onChange={(e) => setProtectedSavingsStr(e.target.value)}
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Monthly Goal (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={monthlyGoalStr}
                    onChange={(e) => setMonthlyGoalStr(e.target.value)}
                    className="font-mono-tabular"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cashTracking}
                    onChange={(e) => setCashTracking(e.target.checked)}
                    className="rounded accent-[#007A38]"
                  />
                  <span>
                    Enable Cash Wallet tracking (treat ATM withdrawals as
                    neutral cash transfers)
                  </span>
                </label>

                <Button
                  type="submit"
                  variant="default"
                  disabled={savingSection === "salary"}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Update Income &amp; Reserves</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 3. Manage Bank Accounts */}
        <Card id="accounts">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#007A38]" />
              <span>Manage Bank Accounts (Manual Ledger)</span>
            </CardTitle>
            <CardDescription>
              Only masked last-4 identifiers are stored—never full account
              numbers or banking credentials
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {bankAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F7F9FC]/60 px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#041335]">
                      {acc.institutionName}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      {acc.accountLabel} · {acc.maskedAccountNumber}
                    </span>
                    {acc.isPrimarySalary && (
                      <Badge variant="emerald">Primary Salary</Badge>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-sm font-bold text-[#041335]">
                    {formatINR(acc.balancePaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAccount(acc.id)}
                    aria-label={`Delete ${acc.institutionName}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <form
              onSubmit={(e) => void handleAddAccount(e)}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Bank Name
                </label>
                <Input
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Nickname
                </label>
                <Input
                  value={newAccLabel}
                  onChange={(e) => setNewAccLabel(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Last 4 Digits
                </label>
                <Input
                  maxLength={4}
                  value={newAccLast4}
                  onChange={(e) =>
                    setNewAccLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="4821"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Balance (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newAccBalanceStr}
                  onChange={(e) => setNewAccBalanceStr(e.target.value)}
                  placeholder="50000"
                  required
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#334155]">
                  <input
                    type="checkbox"
                    checked={newAccPrimary}
                    onChange={(e) => setNewAccPrimary(e.target.checked)}
                    className="accent-[#007A38]"
                  />
                  <span>Primary</span>
                </label>
                <Button type="submit" variant="outline" size="sm">
                  <Plus className="h-3.5 w-3.5 text-[#007A38]" />
                  <span>Add</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 4. Manage Credit Cards */}
        <Card id="cards">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCardIcon className="h-4 w-4 text-[#007A38]" />
              <span>Manage Credit Cards</span>
            </CardTitle>
            <CardDescription>
              Unused limits are excluded from Safe-to-Spend; unbilled spends are
              reserved automatically
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ledger.creditCards.map((cc) => (
              <div
                key={cc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F7F9FC]/60 px-4 py-3"
              >
                <div>
                  <span className="text-sm font-semibold text-[#041335]">
                    {cc.issuerName} {cc.cardName}
                  </span>
                  <span className="ml-2 text-xs text-[#64748B]">
                    {cc.maskedCardNumber} · Limit {formatINR(cc.creditLimitPaise)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-sm font-semibold text-[#041335]">
                    Due{" "}
                    {formatINR(cc.statementDuePaise + cc.unbilledSpendsPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCreditCard(cc.id)}
                    aria-label={`Delete ${cc.cardName}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <form
              onSubmit={(e) => void handleAddCreditCard(e)}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Issuer
                </label>
                <Input
                  value={newCcIssuer}
                  onChange={(e) => setNewCcIssuer(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Card Name
                </label>
                <Input
                  value={newCcName}
                  onChange={(e) => setNewCcName(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Last 4 Digits
                </label>
                <Input
                  maxLength={4}
                  value={newCcLast4}
                  onChange={(e) =>
                    setNewCcLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="9012"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Credit Limit (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newCcLimitStr}
                  onChange={(e) => setNewCcLimitStr(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Statement Due (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newCcDueStr}
                  onChange={(e) => setNewCcDueStr(e.target.value)}
                />
              </div>
              <div className="sm:col-span-1">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <Plus className="h-3.5 w-3.5 text-[#007A38]" />
                  <span>Add</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 5. Manage Recurring Expenses */}
        <Card id="bills">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#007A38]" />
              <span>Manage Recurring Expenses &amp; Commitments</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {ledger.obligations.map((ob) => (
              <div
                key={ob.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F7F9FC]/60 px-4 py-3"
              >
                <div>
                  <span className="text-sm font-semibold text-[#041335]">
                    {ob.title}
                  </span>
                  <span className="ml-2 text-xs text-[#64748B]">
                    {OBLIGATION_CATEGORY_LABELS[ob.category]} · Due{" "}
                    {ob.dueDateIso}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-sm font-semibold text-[#041335]">
                    {formatINR(ob.allocatedPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBill(ob.id)}
                    aria-label={`Delete ${ob.title}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <form
              onSubmit={(e) => void handleAddRecurringBill(e)}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Expense Title
                </label>
                <Input
                  value={newBillTitle}
                  onChange={(e) => setNewBillTitle(e.target.value)}
                  placeholder="e.g., House Rent, Broadband"
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Category
                </label>
                <SelectNative
                  value={newBillCat}
                  onChange={(e) =>
                    setNewBillCat(e.target.value as ObligationCategory)
                  }
                >
                  {Object.entries(OBLIGATION_CATEGORY_LABELS).map(
                    ([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    )
                  )}
                </SelectNative>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Amount (₹)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={newBillAmtStr}
                  onChange={(e) => setNewBillAmtStr(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-3 flex gap-2">
                <Input
                  type="date"
                  value={newBillDate}
                  onChange={(e) => setNewBillDate(e.target.value)}
                />
                <Button type="submit" variant="outline" size="sm">
                  <Plus className="h-3.5 w-3.5 text-[#007A38]" />
                  <span>Add</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 6. Manage Savings Goals */}
        <Card id="goals">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-[#007A38]" />
              <span>Virtual Savings Goals</span>
            </CardTitle>
            <CardDescription>
              Track goal milestones without locking real bank funds
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {(ledger.goals ?? []).map((g) => (
              <div
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F7F9FC]/60 px-4 py-3"
              >
                <div>
                  <span className="text-sm font-semibold text-[#041335]">
                    {g.title}
                  </span>
                  <span className="ml-2 text-xs text-[#64748B]">
                    {SAVINGS_GOAL_CATEGORY_LABELS[g.category]} · +
                    {formatINR(g.monthlyContributionPaise)}/mo
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-sm font-semibold text-[#007A38]">
                    {formatINR(g.existingSavedPaise)} /{" "}
                    {formatINR(g.targetAmountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteGoal(g.id)}
                    aria-label={`Delete ${g.title}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}

            <form
              onSubmit={(e) => void handleAddGoal(e)}
              className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Goal Title
                </label>
                <Input
                  value={newGoalTitle}
                  onChange={(e) => setNewGoalTitle(e.target.value)}
                  placeholder="e.g., Ladakh Trip, Emergency Cushion"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Category
                </label>
                <SelectNative
                  value={newGoalCat}
                  onChange={(e) =>
                    setNewGoalCat(e.target.value as SavingsGoalCategory)
                  }
                >
                  {Object.entries(SAVINGS_GOAL_CATEGORY_LABELS).map(
                    ([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    )
                  )}
                </SelectNative>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Target (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newGoalTargetStr}
                  onChange={(e) => setNewGoalTargetStr(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Saved So Far (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newGoalSavedStr}
                  onChange={(e) => setNewGoalSavedStr(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Monthly (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={newGoalMonthlyStr}
                  onChange={(e) => setNewGoalMonthlyStr(e.target.value)}
                />
              </div>
              <div className="sm:col-span-1">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="w-full"
                >
                  <Plus className="h-3.5 w-3.5 text-[#007A38]" />
                  <span>Add</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* 7. Financial Connections & Data Source Adapters */}
        <Card id="connections">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#007A38]" />
              <span>Financial Connections &amp; Source Adapters</span>
            </CardTitle>
            <CardDescription>
              Actual availability of financial data channels—Google Sign-In grants
              identity authentication only and never accesses Gmail, SMS, or bank
              logins
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#007A38]">
                Active &amp; Available Now
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FINANCIAL_DATA_SOURCES.filter(
                  (s) => s.availability === "available_now"
                ).map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-slate-200/90 bg-white p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#041335]">
                        {src.title}
                      </span>
                      <Badge variant="emerald" className="text-[10px]">
                        Available Now
                      </Badge>
                    </div>
                    <p className="mt-1 text-slate-600">{src.description}</p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      Privacy: {src.privacyScope}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Planned Consent-Based Integrations (Not Connected)
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FINANCIAL_DATA_SOURCES.filter(
                  (s) => s.availability === "planned_future"
                ).map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-slate-200/80 bg-[#F7F9FC] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#041335]">
                        {src.title}
                      </span>
                      <Badge variant="muted" className="text-[10px]">
                        Planned
                      </Badge>
                    </div>
                    <p className="mt-1 text-slate-600">{src.description}</p>
                    {src.externalDependencyNote && (
                      <p className="mt-1 text-[10px] text-slate-500">
                        Dependency: {src.externalDependencyNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
