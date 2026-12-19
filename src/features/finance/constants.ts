import type { ObligationCategory, PaymentMode, SpendingCategory } from "./types";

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
  rent: "Home Rent",
  loan_emi: "Loan EMIs",
  groceries: "Groceries & Provisions",
  utilities: "Electricity & Utilities",
  transportation: "Transportation & Fuel",
  insurance: "Insurance Premiums",
  telecom: "Mobile & Broadband",
  credit_card_due: "Credit Card Statement Due",
  other_essential: "Other Essential Expenses",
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
  loan_emi: "loan_emi",
  groceries: "groceries",
  utilities: "utilities",
  transportation: "transportation",
  insurance: "insurance",
  telecom: "telecom",
  credit_card_due: "credit_card_bill",
  other_essential: "other_essential",
};
