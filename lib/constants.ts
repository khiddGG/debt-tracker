export const APP_NAME = "Personal Finance & Debt Tracker";
export const CURRENCY = "PHP";
export const TIMEZONE = "Asia/Manila";
export const LOCALE = "en-PH";

export const ROUTES = {
  login: "/login",
  dashboard: "/dashboard",
  debts: "/debts",
  debtNew: "/debts/new",
  transactions: "/transactions",
  calendar: "/calendar",
  income: "/income",
  expenses: "/expenses",
  budgets: "/budgets",
  savings: "/savings",
  reports: "/reports",
  settings: "/settings",
} as const;

export const DEBT_STATUSES = ["active", "fully_paid", "overdue", "archived"] as const;
export const INTEREST_TYPES = ["none", "fixed_amount", "percentage"] as const;
export const INTEREST_FREQUENCIES = ["one_time", "monthly", "yearly"] as const;
export const CALC_BASES = ["original_principal", "remaining_principal"] as const;
export const CALC_METHODS = ["simple", "compounded"] as const;
export const ALLOCATION_MODES = ["interest_first", "principal_first", "manual"] as const;
export const SCHEDULE_TYPES = ["one_time", "weekly", "biweekly", "monthly"] as const;
export const PAYMENT_METHODS = ["Cash", "GCash", "Maya", "Bank Transfer", "Other"] as const;

export const DEFAULT_CATEGORIES = [
  "Personal Loan",
  "Lending Institution",
  "Credit Card",
  "Buy Now, Pay Later",
  "Salary Loan",
  "Gadget Installment",
  "Family or Friends",
  "Other Debt",
];
