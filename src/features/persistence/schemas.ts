import { z } from "zod";

export const lastFourDigitsSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Enter exactly the last 4 digits (never full numbers)");

export const onboardingAccountDraftSchema = z.object({
  id: z.string().min(1),
  bankName: z.string().trim().min(2, "Enter bank name").max(80),
  nickname: z.string().trim().min(2, "Enter account nickname").max(80),
  accountType: z.enum(["salary_savings", "savings", "current"]),
  lastFourDigits: lastFourDigitsSchema,
  currentBalanceRupees: z.number().min(0).max(500_000_000),
  protectedSavingsRupees: z.number().min(0).max(500_000_000),
  isPrimarySalary: z.boolean(),
  hasDebitCard: z.boolean(),
  debitCardNetwork: z.enum(["RuPay", "Visa", "Mastercard"]).optional(),
  debitCardLastFour: z.string().trim().optional(),
});

export const onboardingExpenseDraftSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2, "Enter expense name").max(100),
  category: z.enum([
    "rent",
    "electricity",
    "water",
    "utilities",
    "telecom",
    "groceries",
    "transportation",
    "insurance",
    "medical",
    "education",
    "subscriptions",
    "family_support",
    "other_essential",
  ]),
  amountRupees: z.number().min(0).max(50_000_000),
  dueDateIso: z.string().min(8),
  recurrence: z.enum(["monthly", "quarterly", "yearly", "one_time"]),
  paymentAccountId: z.string(),
  isPaidThisCycle: z.boolean(),
});

export const onboardingCreditCardDraftSchema = z.object({
  id: z.string().min(1),
  issuerName: z.string().trim().min(2).max(80),
  cardName: z.string().trim().min(2).max(80),
  network: z.enum(["RuPay", "Visa", "Mastercard"]),
  lastFourDigits: lastFourDigitsSchema,
  creditLimitRupees: z.number().min(0).max(100_000_000),
  outstandingBalanceRupees: z.number().min(0).max(100_000_000),
  minimumDueRupees: z.number().min(0).max(100_000_000),
  statementDay: z.number().int().min(1).max(28),
  dueDateIso: z.string().min(8),
});

export const onboardingLoanDraftSchema = z.object({
  id: z.string().min(1),
  loanType: z.string().trim().min(2).max(80),
  lenderName: z.string().trim().min(2).max(80),
  outstandingPrincipalRupees: z.number().min(0).max(1_000_000_000),
  monthlyEmiRupees: z.number().min(0).max(50_000_000),
  interestRatePercent: z.number().min(0).max(60),
  remainingTenureMonths: z.number().int().min(1).max(480),
  nextDueDateIso: z.string().min(8),
});

export const onboardingGoalDraftSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(100),
  category: z.enum([
    "emergency_fund",
    "travel",
    "education",
    "vehicle",
    "home_purchase",
    "custom",
  ]),
  targetAmountRupees: z.number().min(0).max(1_000_000_000),
  existingSavingsRupees: z.number().min(0).max(1_000_000_000),
  monthlyContributionRupees: z.number().min(0).max(50_000_000),
  targetDateIso: z.string().min(8),
});

export const onboardingDraftSchema = z.object({
  currentStep: z.number().int().min(1).max(7),
  // Step 1 — About You
  displayName: z.string().trim().min(1, "Enter your name").max(80),
  city: z.string().trim().max(80).default(""),
  occupation: z.string().trim().max(80).default(""),
  employmentType: z.enum([
    "salaried",
    "freelancer",
    "business_owner",
    "student",
  ]),
  preferredLanguage: z.enum(["en", "hi", "mr"]),
  currency: z.literal("INR"),
  financialPriorities: z.array(z.string()).max(10),
  // Step 2 — Income
  monthlySalaryRupees: z.number().min(0).max(100_000_000),
  salaryCreditDay: z.number().int().min(1).max(28),
  expectedNextSalaryDateIso: z.string().min(8),
  additionalIncomeLabel: z.string().trim().max(100).default(""),
  additionalMonthlyIncomeRupees: z.number().min(0).max(100_000_000),
  // Step 3 — Bank Accounts
  accounts: z.array(onboardingAccountDraftSchema),
  cashOnHandRupees: z.number().min(0).max(10_000_000).default(0),
  cashTrackingEnabled: z.boolean().default(true),
  // Step 4 — Monthly Expenses
  expenses: z.array(onboardingExpenseDraftSchema),
  // Step 5 — Credit Cards & Loans
  creditCards: z.array(onboardingCreditCardDraftSchema),
  loans: z.array(onboardingLoanDraftSchema),
  // Step 6 — Savings & Financial Goals
  monthlySavingsTargetRupees: z.number().min(0).max(100_000_000),
  goals: z.array(onboardingGoalDraftSchema),
});

export type OnboardingDraft = z.infer<typeof onboardingDraftSchema>;
export type OnboardingAccountDraft = z.infer<
  typeof onboardingAccountDraftSchema
>;
export type OnboardingExpenseDraft = z.infer<
  typeof onboardingExpenseDraftSchema
>;
export type OnboardingCreditCardDraft = z.infer<
  typeof onboardingCreditCardDraftSchema
>;
export type OnboardingLoanDraft = z.infer<typeof onboardingLoanDraftSchema>;
export type OnboardingGoalDraft = z.infer<typeof onboardingGoalDraftSchema>;
