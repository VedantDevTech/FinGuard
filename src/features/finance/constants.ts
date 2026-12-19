import type {
  ObligationCategory,
  PaymentMode,
  SavingsGoalCategory,
  SpendingCategory,
} from "./types";

export const SPENDING_CATEGORY_LABELS: Record<SpendingCategory, string> = {
  salary: "Salary Credit",
  refund: "Refund & Cashback",
  rent: "Home Rent",
  loan_emi: "Loan EMIs",
  groceries: "Groceries & Daily Needs",
  utilities: "Electricity & Utilities",
  transportation: "Commute & Fuel",
  insurance: "Health & Term Insurance",
  telecom: "Mobile & Fiber Internet",
  credit_card_bill: "Credit Card Repayment",
  dining_cafe: "Dining, Cafes & Food Delivery",
  shopping_ecommerce: "E-Commerce & Apparel",
  subscriptions: "Digital Subscriptions",
  fitness_health: "Fitness & Pharmacy",
  entertainment: "Movies & Outings",
  travel: "Travel & Stays",
  personal_care: "Quick Commerce & Personal Care",
  internal_transfer: "Self Account Transfer",
  cash_withdrawal: "ATM Cash Withdrawal",
  other_essential: "Other Essential Expenses",
  other_discretionary: "Discretionary Miscellaneous",
};

export const OBLIGATION_CATEGORY_LABELS: Record<ObligationCategory, string> = {
  rent: "House Rent",
  electricity: "Electricity",
  water: "Water",
  utilities: "Electricity & Utilities",
  telecom: "Internet & Mobile Recharge",
  groceries: "Groceries & Provisions",
  transportation: "Transportation & Fuel",
  insurance: "Insurance Premiums",
  medical: "Medical Expenses",
  education: "Education",
  subscriptions: "Subscriptions",
  family_support: "Family Support",
  loan_emi: "Loan EMIs",
  credit_card_due: "Credit Card Statement Due",
  other_essential: "Other Custom Expense",
};

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  UPI: "UPI",
  UPI_QR: "UPI QR Scan",
  DEBIT_CARD: "Debit Card",
  CREDIT_CARD: "Credit Card",
  NEFT: "NEFT",
  RTGS: "RTGS",
  IMPS: "IMPS",
  NACH_EMI: "NACH Auto-Debit",
  BBPS_UTILITY: "BBPS BillPay",
  ATM_WITHDRAWAL: "ATM Withdrawal",
  CASH: "Cash",
  INTERNAL_TRANSFER: "Self Transfer",
  INTERNATIONAL_CARD: "International Card",
};

export const OBLIGATION_TO_SPENDING_CATEGORY: Record<
  ObligationCategory,
  SpendingCategory
> = {
  rent: "rent",
  electricity: "utilities",
  water: "utilities",
  utilities: "utilities",
  groceries: "groceries",
  transportation: "transportation",
  insurance: "insurance",
  medical: "fitness_health",
  education: "other_essential",
  subscriptions: "subscriptions",
  family_support: "other_essential",
  telecom: "telecom",
  loan_emi: "loan_emi",
  credit_card_due: "credit_card_bill",
  other_essential: "other_essential",
};

export const SAVINGS_GOAL_CATEGORY_LABELS: Record<SavingsGoalCategory, string> =
  {
    emergency_fund: "Emergency Fund",
    travel: "Travel & Vacation",
    education: "Higher Education",
    vehicle: "Vehicle Purchase",
    home_purchase: "Home Down Payment",
    custom: "Custom Goal",
  };
