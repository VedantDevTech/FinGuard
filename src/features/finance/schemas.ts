import { z } from "zod";

export const addTransactionInputSchema = z
  .object({
    entryType: z.enum([
      "discretionary_expense",
      "pay_obligation",
      "internal_transfer",
      "atm_withdrawal",
      "income_or_refund",
    ]),
    amountRupees: z
      .number({ error: "Enter a valid rupee amount" })
      .positive("Amount must be greater than ₹0")
      .max(10_000_000, "Amount exceeds single-entry safety cap"),
    merchant: z.string().trim().min(2, "Enter merchant or description").max(80),
    description: z.string().trim().max(140).optional().default(""),
    paymentMode: z.enum([
      "UPI",
      "UPI_QR",
      "DEBIT_CARD",
      "CREDIT_CARD",
      "NEFT",
      "RTGS",
      "IMPS",
      "NET_BANKING",
      "AUTO_DEBIT",
      "NACH_EMI",
      "ECS",
      "BBPS_UTILITY",
      "ATM_WITHDRAWAL",
      "CASH",
      "INTERNAL_TRANSFER",
      "INTERNATIONAL_CARD",
    ]),
    category: z.enum([
      "salary",
      "refund",
      "rent",
      "loan_emi",
      "groceries",
      "utilities",
      "transportation",
      "insurance",
      "telecom",
      "credit_card_bill",
      "dining_cafe",
      "shopping_ecommerce",
      "subscriptions",
      "fitness_health",
      "entertainment",
      "travel",
      "personal_care",
      "internal_transfer",
      "cash_withdrawal",
      "other_essential",
      "other_discretionary",
    ]),
    sourceAccountId: z.string().optional(),
    destinationAccountId: z.string().optional(),
    creditCardId: z.string().optional(),
    linkedObligationId: z.string().optional(),
    timestampIso: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.entryType === "internal_transfer") {
      if (!val.sourceAccountId || !val.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "Select both source and destination accounts",
          path: ["destinationAccountId"],
        });
      } else if (val.sourceAccountId === val.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "Source and destination accounts must be different",
          path: ["destinationAccountId"],
        });
      }
    }

    if (val.entryType === "pay_obligation" && !val.linkedObligationId) {
      ctx.addIssue({
        code: "custom",
        message: "Select which upcoming obligation is being paid",
        path: ["linkedObligationId"],
      });
    }

    if (val.paymentMode === "CREDIT_CARD" && !val.creditCardId) {
      ctx.addIssue({
        code: "custom",
        message: "Select a credit card",
        path: ["creditCardId"],
      });
    }
  });

export type AddTransactionInput = z.infer<typeof addTransactionInputSchema>;

export const salaryBudgetUpdateSchema = z.object({
  monthlyNetSalaryRupees: z.number().min(0).max(50_000_000),
  salaryCreditDay: z.number().int().min(1).max(28),
  nextSalaryDateIso: z.string().min(8),
  protectedSavingsRupees: z.number().min(0).max(100_000_000),
  monthlySavingsGoalRupees: z.number().min(0).max(50_000_000),
  cashTrackingEnabled: z.boolean(),
  obligations: z.array(
    z.object({
      id: z.string(),
      title: z.string().trim().min(1).max(80),
      allocatedRupees: z.number().min(0).max(10_000_000),
      paidRupees: z.number().min(0).max(10_000_000),
      dueDateIso: z.string().min(8),
    })
  ),
});

export type SalaryBudgetUpdateInput = z.infer<typeof salaryBudgetUpdateSchema>;
