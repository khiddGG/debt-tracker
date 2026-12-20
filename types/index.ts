export type DebtStatus = "active" | "fully_paid" | "overdue" | "archived";
export type InterestType = "none" | "fixed_amount" | "percentage";
export type InterestFrequency = "one_time" | "monthly" | "yearly";
export type CalcBase = "original_principal" | "remaining_principal" | "current_balance";
export type CalcMethod = "simple" | "compounded";
export type PostingType = "legacy_import" | "monthly" | "yearly" | "one_time" | "fully_paid_skip" | "manual_adjustment";
export type AllocationMode = "interest_first" | "principal_first" | "manual";
export type ScheduleType = "one_time" | "weekly" | "biweekly" | "monthly";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  is_owner: boolean;
  created_at: string;
}

export interface DebtCategory {
  id: string;
  owner_id: string;
  name: string;
  is_default: boolean;
}

export type InterestModel = "legacy" | "upfront_once";

export interface Debt {
  id: string;
  owner_id: string;
  category_id: string | null;
  name: string;
  creditor_name: string;
  principal_original: string;
  principal_remaining: string;
  current_balance: string;
  borrowed_date: string;
  due_date: string | null;
  next_due_date?: string | null;
  interest_model?: InterestModel;
  interest_rate_percent?: string | null;
  upfront_interest_amount?: string;
  status: DebtStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InterestRule {
  id: string;
  debt_id: string;
  owner_id: string;
  interest_type: InterestType;
  rate_percent: string | null;
  fixed_amount: string | null;
  frequency: InterestFrequency;
  calculation_base: CalcBase;
  calculation_method: CalcMethod;
  start_date: string;
  monthly_posting_day: number;
  is_active: boolean;
}

export interface InterestEntry {
  id: string;
  debt_id: string;
  owner_id: string;
  rule_id: string | null;
  period_start: string;
  period_end: string;
  billing_period: string | null;
  posted_date: string | null;
  previous_balance: string;
  rate_percent: string | null;
  new_balance: string;
  calculation_method: CalcMethod | null;
  posting_type: PostingType;
  amount: string;
  is_void: boolean;
  created_at: string;
}

export interface DebtCharge {
  id: string;
  debt_id: string;
  owner_id: string;
  charge_type: string;
  amount: string;
  charge_date: string;
  notes: string | null;
  is_void: boolean;
}

export interface PaymentSchedule {
  id: string;
  debt_id: string;
  owner_id: string;
  schedule_type: ScheduleType;
  amount_due: string | null;
  next_due_date: string;
  day_of_month: number | null;
  weekday: number | null;
  is_active: boolean;
}

export interface Payment {
  id: string;
  debt_id: string;
  owner_id: string;
  amount: string;
  payment_date: string;
  method: string;
  reference_number: string | null;
  notes: string | null;
  allocation_mode: AllocationMode;
  submission_key?: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
}

export interface PaymentAllocation {
  id: string;
  payment_id: string;
  debt_id: string;
  owner_id: string;
  allocation_type: "principal" | "interest" | "charge";
  target_id: string | null;
  amount: string;
}

export interface Income {
  id: string;
  owner_id: string;
  source: string;
  category: string;
  amount: string;
  received_date: string;
  notes: string | null;
}

export interface Expense {
  id: string;
  owner_id: string;
  category_id: string | null;
  name: string;
  amount: string;
  expense_date: string;
  payment_method: string | null;
  notes: string | null;
}

export interface ExpenseCategory { id: string; owner_id: string; name: string; }

export interface Budget {
  id: string;
  owner_id: string;
  month: string; // YYYY-MM-01
  category: string;
  amount: string;
  notes: string | null;
}

export interface SavingsGoal {
  id: string;
  owner_id: string;
  name: string;
  target_amount: string;
  current_amount: string;
  target_date: string | null;
  notes: string | null;
}

export interface SavingsTransaction {
  id: string;
  goal_id: string;
  owner_id: string;
  amount: string;
  transaction_date: string;
  transaction_type: "deposit" | "withdrawal";
  notes: string | null;
}

export interface NotificationPreference {
  owner_id: string;
  recipient_email: string;
  reminders_enabled: boolean;
  reminder_days: number[];
  advisory_14_enabled: boolean;
  advisory_29_enabled: boolean;
  advisory_window_days: number;
  monthly_summary_enabled: boolean;
  monthly_summary_day: number;
  feb29_fallback: "last_day" | "skip";
  send_hour_manila: number;
}

export interface NotificationLog {
  id: string;
  owner_id: string;
  debt_id: string | null;
  type: string;
  channel: string;
  recipient: string;
  subject: string;
  status: "sent" | "failed" | "skipped";
  idempotency_key: string;
  error: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  owner_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  before: unknown;
  after: unknown;
  created_at: string;
}

export type PaymentPreview = {
  currentBalance: string;
  paymentAmount: string;
  remainingBalance: string;
  nextDueDate: string | null;
  note: string;
  overpayment: boolean;
};

export type ActionResult<T = void> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
