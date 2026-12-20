import { z } from "zod";

const money = z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount (up to 2 decimals)").refine(v => Number(v) >= 0, "Amount must not be negative");
const positiveMoney = money.refine(v => Number(v) > 0, "Amount must be greater than 0");
const ratePercent = z.string().regex(/^\d+(\.\d{1,4})?$/, "Enter a valid rate (up to 4 decimals)").refine(v => Number(v) >= 0, "Rate must not be negative");
const postingDay = z.string().regex(/^([1-9]|[12]\d|3[01])$/, "Posting day must be from 1 to 31");
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date");

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const debtSchema = z.object({
  name: z.string().max(120).optional().or(z.literal("")),
  creditor_name: z.string().min(1, "Creditor name is required").max(120),
  category_id: z.string().uuid().optional().or(z.literal("")),
  principal_original: positiveMoney,
  borrowed_date: dateStr,
  due_date: dateStr.optional().or(z.literal("")),
  status: z.enum(["active", "fully_paid", "overdue", "archived"]).default("active"),
  notes: z.string().max(2000).optional().or(z.literal("")),
  // interest (simplified upfront model for new debts; legacy fields optional for compatibility)
  interest_type: z.enum(["none", "fixed_amount", "percentage"]),
  rate_percent: ratePercent.optional().or(z.literal("")),
  fixed_amount: z.string().optional().or(z.literal("")),
  frequency: z.enum(["one_time", "monthly", "yearly"]).optional().or(z.literal("")),
  calculation_base: z.enum(["original_principal", "remaining_principal", "current_balance"]).optional().or(z.literal("")),
  calculation_method: z.enum(["simple", "compounded"]).optional().or(z.literal("")),
  interest_start_date: dateStr.optional().or(z.literal("")),
  monthly_posting_day: postingDay.optional().or(z.literal("")),
  // schedule legacy fields (unused for new upfront model)
  schedule_type: z.enum(["one_time", "weekly", "biweekly", "monthly"]).optional().or(z.literal("")),
  schedule_amount_due: z.string().optional().or(z.literal("")),
  schedule_next_due_date: dateStr.optional().or(z.literal("")),
});

export const debtUpdateSchema = z.object({
  creditor_name: z.string().min(1, "Creditor name is required").max(120),
  category_id: z.string().uuid().optional().or(z.literal("")),
  status: z.enum(["active", "fully_paid", "overdue", "archived"]).default("active"),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export const paymentSchema = z.object({
  debt_id: z.string().uuid("Select a debt"),
  amount: positiveMoney,
  payment_date: dateStr,
  notes: z.string().max(2000).optional().or(z.literal("")),
  submission_key: z.string().regex(/^[A-Za-z0-9_-]{8,120}$/, "Invalid submission key").optional().or(z.literal("")),
});

export const voidPaymentSchema = z.object({
  payment_id: z.string().uuid(),
  reason: z.string().min(3, "Reason is required").max(500),
});

export const incomeSchema = z.object({
  source: z.string().min(1).max(120),
  category: z.string().min(1).max(80),
  amount: positiveMoney,
  received_date: dateStr,
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export const expenseSchema = z.object({
  name: z.string().min(1).max(120),
  category_id: z.string().uuid().optional().or(z.literal("")),
  new_category: z.string().max(80).optional().or(z.literal("")),
  amount: positiveMoney,
  expense_date: dateStr,
  payment_method: z.string().max(60).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}-01$/, "Month must be YYYY-MM-01"),
  category: z.string().min(1).max(80),
  amount: positiveMoney,
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export const savingsGoalSchema = z.object({
  name: z.string().min(1).max(120),
  target_amount: positiveMoney,
  target_date: dateStr.optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export const savingsTxSchema = z.object({
  goal_id: z.string().uuid(),
  amount: positiveMoney,
  transaction_date: dateStr,
  transaction_type: z.enum(["deposit", "withdrawal"]),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export const settingsSchema = z.object({
  recipient_email: z.string().email(),
  reminders_enabled: z.boolean(),
  reminder_days: z.array(z.number().int().min(0).max(60)).min(1),
  advisory_14_enabled: z.boolean(),
  advisory_29_enabled: z.boolean(),
  advisory_window_days: z.number().int().min(1).max(90),
  monthly_summary_enabled: z.boolean(),
  feb29_fallback: z.enum(["last_day", "skip"]),
  send_hour_manila: z.number().int().min(0).max(23),
  default_payment_method: z.string().min(1),
  default_allocation_mode: z.enum(["interest_first", "principal_first", "manual"]),
  theme: z.enum(["light", "dark"]),
  date_format: z.string().min(1),
  default_schedule_type: z.enum(["none", "one_time", "weekly", "biweekly", "monthly"]).default("none"),
  default_schedule_day_of_month: z.number().int().min(1).max(31).optional(),
});

export type DebtInput = z.infer<typeof debtSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
