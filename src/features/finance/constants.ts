import type {
  DetailedTransactionCategory,
  NeedVsWant,
  ObligationCategory,
  PaymentMode,
  SavingsGoalCategory,
  SpendingCategory,
  SpendingPurpose,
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
  NET_BANKING: "Net Banking",
  AUTO_DEBIT: "Auto-Debit",
  NACH_EMI: "NACH Auto-Debit",
  ECS: "ECS Mandate",
  BBPS_UTILITY: "BBPS BillPay",
  ATM_WITHDRAWAL: "ATM Withdrawal",
  CASH: "Cash",
  INTERNAL_TRANSFER: "Self Transfer",
  INTERNATIONAL_CARD: "International Card",
};

export const DETAILED_CATEGORY_LABELS: Record<
  DetailedTransactionCategory,
  string
> = {
  salary: "Salary",
  freelance_income: "Freelance Income",
  business_income: "Business Income",
  rent: "Rent",
  groceries: "Groceries",
  tea_snacks: "Tea & Snacks",
  breakfast: "Breakfast",
  canteen: "Canteen",
  restaurants: "Restaurants",
  food_delivery: "Food Delivery",
  transportation: "Transportation",
  fuel: "Fuel",
  electricity: "Electricity",
  water: "Water",
  mobile_recharge: "Mobile Recharge",
  internet: "Internet",
  shopping: "Shopping",
  ecommerce: "E-Commerce",
  entertainment: "Entertainment",
  travel: "Travel",
  healthcare: "Healthcare",
  education: "Education",
  subscriptions: "Subscriptions",
  insurance: "Insurance",
  loan_emi: "Loan EMI",
  credit_card_repayment: "Credit Card Repayment",
  investment: "Investment",
  savings_transfer: "Savings Transfer",
  atm_withdrawal: "ATM Withdrawal",
  bank_transfer: "Bank Transfer",
  refund: "Refund",
  other: "Uncategorized / Other",
};

export const SPENDING_PURPOSE_LABELS: Record<SpendingPurpose, string> = {
  essential: "Essential",
  discretionary: "Discretionary",
  savings: "Savings",
  investment: "Investment",
  debt_repayment: "Debt Repayment",
  internal_transfer: "Internal Transfer",
  business: "Business",
  unknown: "Needs Review",
};

export function mapDetailedCategoryToLedger(
  detailed: DetailedTransactionCategory,
  purpose?: SpendingPurpose
): {
  category: SpendingCategory;
  classification: NeedVsWant;
  defaultPurpose: SpendingPurpose;
} {
  switch (detailed) {
    case "salary":
    case "freelance_income":
    case "business_income":
      return {
        category: "salary",
        classification: "income_inflow",
        defaultPurpose: purpose ?? "essential",
      };
    case "refund":
      return {
        category: "refund",
        classification: "income_inflow",
        defaultPurpose: purpose ?? "essential",
      };
    case "rent":
      return {
        category: "rent",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "groceries":
      return {
        category: "groceries",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "tea_snacks":
    case "breakfast":
    case "canteen":
      return {
        category: "dining_cafe",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "restaurants":
    case "food_delivery":
      return {
        category: "dining_cafe",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "transportation":
    case "fuel":
      return {
        category: "transportation",
        classification:
          purpose === "discretionary" ? "discretionary_want" : "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "electricity":
    case "water":
      return {
        category: "utilities",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "mobile_recharge":
    case "internet":
      return {
        category: "telecom",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "shopping":
    case "ecommerce":
      return {
        category: "shopping_ecommerce",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "entertainment":
      return {
        category: "entertainment",
        classification: "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "travel":
      return {
        category: "travel",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "healthcare":
      return {
        category: "fitness_health",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "education":
      return {
        category: "other_essential",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "subscriptions":
      return {
        category: "subscriptions",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "discretionary",
      };
    case "insurance":
      return {
        category: "insurance",
        classification: "essential_need",
        defaultPurpose: purpose ?? "essential",
      };
    case "loan_emi":
      return {
        category: "loan_emi",
        classification: "essential_need",
        defaultPurpose: purpose ?? "debt_repayment",
      };
    case "credit_card_repayment":
      return {
        category: "credit_card_bill",
        classification: "liability_settlement",
        defaultPurpose: purpose ?? "debt_repayment",
      };
    case "investment":
    case "savings_transfer":
    case "bank_transfer":
      return {
        category: "internal_transfer",
        classification: "savings_transfer",
        defaultPurpose:
          purpose ??
          (detailed === "investment"
            ? "investment"
            : detailed === "savings_transfer"
              ? "savings"
              : "internal_transfer"),
      };
    case "atm_withdrawal":
      return {
        category: "cash_withdrawal",
        classification: "savings_transfer",
        defaultPurpose: purpose ?? "internal_transfer",
      };
    case "other":
    default:
      return {
        category:
          purpose === "essential" ? "other_essential" : "other_discretionary",
        classification:
          purpose === "essential" ? "essential_need" : "discretionary_want",
        defaultPurpose: purpose ?? "unknown",
      };
  }
}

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
