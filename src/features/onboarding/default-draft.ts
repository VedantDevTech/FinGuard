import type { OnboardingDraft } from "@/features/persistence/schemas";

export function getNextFirstOfMonthIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
  return next.toISOString().slice(0, 10);
}

export function getDefaultDueDateIso(dayOfMonth = 5): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const candidate = new Date(Date.UTC(year, month, dayOfMonth));
  if (candidate.getTime() < now.getTime()) {
    candidate.setUTCMonth(candidate.getUTCMonth() + 1);
  }
  return candidate.toISOString().slice(0, 10);
}

export function getOneYearTargetIso(): string {
  const now = new Date();
  const future = new Date(
    Date.UTC(now.getFullYear() + 1, now.getMonth(), 1)
  );
  return future.toISOString().slice(0, 10);
}

export function createInitialOnboardingDraft(
  googleDisplayName: string
): OnboardingDraft {
  return {
    currentStep: 1,
    displayName: googleDisplayName.trim() || "Account Holder",
    city: "",
    occupation: "",
    employmentType: "salaried",
    preferredLanguage: "en",
    currency: "INR",
    financialPriorities: [
      "protect_emergency_savings",
      "pay_bills_on_time",
      "control_daily_upi",
    ],
    monthlySalaryRupees: 0,
    salaryCreditDay: 1,
    expectedNextSalaryDateIso: getNextFirstOfMonthIso(),
    additionalIncomeLabel: "",
    additionalMonthlyIncomeRupees: 0,
    accounts: [
      {
        id: "acc-primary-1",
        bankName: "HDFC Bank",
        nickname: "Primary Salary Account",
        accountType: "salary_savings",
        lastFourDigits: "0000",
        currentBalanceRupees: 0,
        protectedSavingsRupees: 0,
        isPrimarySalary: true,
        hasDebitCard: false,
        debitCardNetwork: "RuPay",
        debitCardLastFour: "",
      },
    ],
    cashOnHandRupees: 0,
    cashTrackingEnabled: true,
    expenses: [],
    creditCards: [],
    loans: [],
    monthlySavingsTargetRupees: 0,
    goals: [],
  };
}

export const FINANCIAL_PRIORITY_OPTIONS = [
  { id: "protect_emergency_savings", label: "Protect emergency savings" },
  { id: "pay_bills_on_time", label: "Pay bills & EMIs on time" },
  { id: "control_daily_upi", label: "Control daily UPI & card spend" },
  { id: "reduce_debt_faster", label: "Reduce loan & credit card debt" },
  { id: "build_goal_wealth", label: "Save for upcoming life goals" },
  { id: "avoid_end_of_month_stress", label: "Avoid month-end cash shortfalls" },
] as const;

export const COMMON_INDIAN_BANKS = [
  "HDFC Bank",
  "ICICI Bank",
  "State Bank of India",
  "Axis Bank",
  "Kotak Mahindra Bank",
  "Bank of Baroda",
  "IDFC FIRST Bank",
  "Yes Bank",
] as const;

export const EXPENSE_PRESET_TEMPLATES = [
  { title: "House Rent", category: "rent" as const, defaultDay: 5 },
  { title: "Electricity Bill", category: "electricity" as const, defaultDay: 10 },
  { title: "Water Supply", category: "water" as const, defaultDay: 12 },
  {
    title: "Internet & Mobile Recharge",
    category: "telecom" as const,
    defaultDay: 15,
  },
  { title: "Monthly Groceries", category: "groceries" as const, defaultDay: 25 },
  {
    title: "Commute & Fuel",
    category: "transportation" as const,
    defaultDay: 28,
  },
  { title: "Health / Life Insurance", category: "insurance" as const, defaultDay: 18 },
  { title: "Medical & Pharmacy", category: "medical" as const, defaultDay: 20 },
  { title: "Education & Courses", category: "education" as const, defaultDay: 10 },
  {
    title: "Digital Subscriptions",
    category: "subscriptions" as const,
    defaultDay: 22,
  },
  { title: "Family Support", category: "family_support" as const, defaultDay: 3 },
  {
    title: "Other Custom Expense",
    category: "other_essential" as const,
    defaultDay: 25,
  },
] as const;
