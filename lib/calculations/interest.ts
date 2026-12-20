import { isOnOrBefore, manilaDateString, lastDayOfMonth } from "@/lib/dates";
import { fromCents, percentOf, toCents } from "@/lib/calculations/money";
import type { CalcBase, CalcMethod, InterestFrequency, InterestType } from "@/types";

export interface BalanceBuckets {
  principalOutstanding: string;
  interestOutstanding: string;
  chargesOutstanding: string;
  totalOutstanding: string;
}

export interface LedgerInterestEntry {
  amount: string;
  period_end: string;
  posted_date?: string | null;
  is_void?: boolean;
}

export interface LedgerCharge {
  amount: string;
  charge_date: string;
  is_void?: boolean;
}

export interface LedgerPayment {
  payment_date: string;
  voided_at?: string | null;
  allocations: { allocation_type: "principal" | "interest" | "charge"; amount: string }[];
}

export interface DuePeriod {
  period_start: string;
  period_end: string;
  posting_date: string;
  posting_type: "monthly" | "yearly" | "one_time";
}

export interface InterestPeriod {
  period_start: string;
  period_end: string;
  posting_date: string;
  posting_type: DuePeriod["posting_type"] | "fully_paid_skip";
  billing_period: string;
  amount: string;
  previous_balance: string;
  rate_percent: string | null;
  new_balance: string;
  calculation_method: CalcMethod;
}

export interface InterestRuleForPosting {
  id: string;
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

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function calendarDate(year: number, month: number, day: number): string {
  const last = Number(lastDayOfMonth(year, month).slice(8, 10));
  const safeDay = Math.min(Math.max(Math.trunc(day) || 1, 1), last);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

function nextMonth(year: number, month: number): { year: number; month: number } {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

function firstPostingDate(startDate: string, day: number, frequency: InterestFrequency): string {
  const [year, month, startDay] = startDate.split("-").map(Number);
  if (frequency === "one_time") return startDate;
  if (frequency === "yearly") {
    const candidate = calendarDate(year, month, startDay);
    return candidate <= startDate ? calendarDate(year + 1, month, startDay) : candidate;
  }
  const candidate = calendarDate(year, month, day);
  if (candidate <= startDate) {
    const following = nextMonth(year, month);
    return calendarDate(following.year, following.month, day);
  }
  return candidate;
}

function nextPostingDate(postingDate: string, rule: InterestRuleForPosting): string | null {
  if (rule.frequency === "one_time") return null;
  const [year, month] = postingDate.split("-").map(Number);
  if (rule.frequency === "yearly") {
    const [, startMonth, startDay] = rule.start_date.split("-").map(Number);
    return calendarDate(year + 1, startMonth, startDay);
  }
  const following = nextMonth(year, month);
  return calendarDate(following.year, following.month, rule.monthly_posting_day);
}

export function getDuePeriods(rule: InterestRuleForPosting, asOfDate: string): DuePeriod[] {
  if (!rule.is_active || rule.interest_type === "none") return [];
  if (!isOnOrBefore(rule.start_date, asOfDate)) return [];
  const periods: DuePeriod[] = [];
  let cursor = rule.start_date;
  let posting = firstPostingDate(rule.start_date, rule.monthly_posting_day, rule.frequency);
  let guard = 0;
  while (isOnOrBefore(posting, asOfDate) && guard < 600) {
    let periodEnd = addDaysISO(posting, -1);
    if (periodEnd < cursor) periodEnd = posting;
    periods.push({
      period_start: cursor,
      period_end: periodEnd,
      posting_date: posting,
      posting_type: rule.frequency,
    });
    if (rule.frequency === "one_time") break;
    cursor = posting;
    const next = nextPostingDate(posting, rule);
    if (!next || next <= posting) break;
    posting = next;
    guard++;
  }
  return periods;
}

export function calculateBalanceBucketsAsOf(args: {
  principalOriginal: string;
  entries: LedgerInterestEntry[];
  charges: LedgerCharge[];
  payments: LedgerPayment[];
  asOfDate: string;
}): BalanceBuckets {
  let paidPrincipal = 0n;
  let paidInterest = 0n;
  let paidCharges = 0n;
  for (const payment of args.payments) {
    if (payment.voided_at || payment.payment_date >= args.asOfDate) continue;
    for (const allocation of payment.allocations || []) {
      const amount = toCents(allocation.amount);
      if (allocation.allocation_type === "principal") paidPrincipal += amount;
      else if (allocation.allocation_type === "interest") paidInterest += amount;
      else if (allocation.allocation_type === "charge") paidCharges += amount;
    }
  }

  let interest = 0n;
  for (const entry of args.entries) {
    if (entry.is_void) continue;
    const effective = entry.posted_date || entry.period_end;
    if (effective < args.asOfDate) interest += toCents(entry.amount);
  }

  let charges = 0n;
  for (const charge of args.charges) {
    if (charge.is_void || charge.charge_date >= args.asOfDate) continue;
    charges += toCents(charge.amount);
  }

  const original = toCents(args.principalOriginal);
  const principalOutstanding = original - paidPrincipal > 0n ? original - paidPrincipal : 0n;
  const interestOutstanding = interest - paidInterest > 0n ? interest - paidInterest : 0n;
  const chargesOutstanding = charges - paidCharges > 0n ? charges - paidCharges : 0n;
  return {
    principalOutstanding: fromCents(principalOutstanding),
    interestOutstanding: fromCents(interestOutstanding),
    chargesOutstanding: fromCents(chargesOutstanding),
    totalOutstanding: fromCents(principalOutstanding + interestOutstanding + chargesOutstanding),
  };
}

export function calculateBalanceAsOf(args: {
  principalOriginal: string;
  entries: LedgerInterestEntry[];
  charges: LedgerCharge[];
  payments: LedgerPayment[];
  asOfDate: string;
}): string {
  return calculateBalanceBucketsAsOf(args).totalOutstanding;
}

export function calculatePeriodInterest(args: {
  rule: Pick<InterestRuleForPosting, "interest_type" | "rate_percent" | "fixed_amount" | "calculation_base" | "calculation_method">;
  principalOriginal: string;
  principalRemaining: string;
  outstandingBeforeThisPeriod: string;
}): string {
  const { rule, principalOriginal, principalRemaining, outstandingBeforeThisPeriod } = args;
  if (rule.interest_type === "none") return "0.00";

  const useOutstanding = rule.calculation_method === "compounded" || rule.calculation_base === "current_balance";
  const baseAmount = useOutstanding
    ? outstandingBeforeThisPeriod
    : rule.calculation_base === "remaining_principal"
      ? principalRemaining
      : principalOriginal;

  if (rule.interest_type === "fixed_amount") {
    const c = toCents(rule.fixed_amount ?? "0.00");
    return fromCents(c < 0n ? 0n : c);
  }

  const rate = rule.rate_percent ?? "5.0000";
  return percentOf(baseAmount, rate);
}

export function generateDueInterestPeriods(args: {
  debt: { status: string; principal_original: string };
  rules: InterestRuleForPosting[];
  entries: LedgerInterestEntry[];
  charges: LedgerCharge[];
  payments: LedgerPayment[];
  existingBillingPeriods: Set<string>;
  asOfDate?: string;
}): InterestPeriod[] {
  const asOf = args.asOfDate ?? manilaDateString();
  const postings: InterestPeriod[] = [];
  const ledgerEntries = [...args.entries];
  const handled = new Set(args.existingBillingPeriods);

  if (args.debt.status === "fully_paid" || args.debt.status === "archived") return postings;

  for (const rule of args.rules) {
    if (!rule.is_active || rule.interest_type === "none") continue;
    for (const due of getDuePeriods(rule, asOf)) {
      const billingPeriod = `${due.posting_date.slice(0, 7)}-01`;
      if (handled.has(billingPeriod)) continue;

      const buckets = calculateBalanceBucketsAsOf({
        principalOriginal: args.debt.principal_original,
        entries: ledgerEntries,
        charges: args.charges,
        payments: args.payments,
        asOfDate: due.posting_date,
      });
      const previousBalance = buckets.totalOutstanding;
      const fullyPaid = toCents(previousBalance) === 0n;
      const amount = fullyPaid
        ? "0.00"
        : calculatePeriodInterest({
            rule,
            principalOriginal: args.debt.principal_original,
            principalRemaining: buckets.principalOutstanding,
            outstandingBeforeThisPeriod: previousBalance,
          });

      postings.push({
        ...due,
        billing_period: billingPeriod,
        amount,
        previous_balance: previousBalance,
        rate_percent: rule.rate_percent ?? null,
        new_balance: fromCents(toCents(previousBalance) + toCents(amount)),
        calculation_method: rule.calculation_method,
        posting_type: fullyPaid ? "fully_paid_skip" : due.posting_type,
      });
      handled.add(billingPeriod);
      ledgerEntries.push({
        amount,
        period_end: due.period_end,
        posted_date: due.posting_date,
        is_void: false,
      });
    }
  }

  return postings;
}

export function getNextInterestPreview(args: {
  debt: { status: string; principal_original: string; current_balance: string };
  rule: InterestRuleForPosting | null;
  paymentDate: string;
  proposedPaymentAmount: string;
  postedBillingPeriods?: Set<string>;
}): {
  nextPostingDate: string | null;
  estimatedInterest: string;
  projectedBalance: string;
  ratePercent: string | null;
  note: string;
} {
  const balance = toCents(args.debt.current_balance);
  const payment = toCents(args.proposedPaymentAmount || "0");
  const remaining = balance - payment > 0n ? balance - payment : 0n;
  const remainingStr = fromCents(remaining);
  const noInterest = { nextPostingDate: null, estimatedInterest: "0.00", projectedBalance: remainingStr, ratePercent: null, note: "" };

  if (remaining === 0n) return { ...noInterest, note: "No additional interest is expected while the debt remains fully settled." };
  if (args.debt.status === "fully_paid" || args.debt.status === "archived") return { ...noInterest, note: "No additional interest is expected while the debt remains settled." };
  const rule = args.rule;
  if (!rule || !rule.is_active || rule.interest_type === "none") return noInterest;

  let posting = firstPostingDate(rule.start_date, rule.monthly_posting_day, rule.frequency);
  let guard = 0;
  let next: string | null = null;
  const posted = args.postedBillingPeriods || new Set<string>();
  while (guard < 720) {
    const billingPeriod = `${posting.slice(0, 7)}-01`;
    if (posting > args.paymentDate && isOnOrBefore(rule.start_date, posting) && !posted.has(billingPeriod)) {
      next = posting;
      break;
    }
    if (rule.frequency === "one_time") {
      if (isOnOrBefore(posting, args.paymentDate) || posted.has(billingPeriod)) next = null;
      break;
    }
    const nxt = nextPostingDate(posting, rule);
    if (!nxt || nxt <= posting) break;
    posting = nxt;
    guard++;
  }
  if (!next) return noInterest;

  const estimated = calculatePeriodInterest({
    rule,
    principalOriginal: args.debt.principal_original,
    principalRemaining: remainingStr,
    outstandingBeforeThisPeriod: remainingStr,
  });
  const ratePercent = rule.interest_type === "percentage" ? (rule.rate_percent ?? "5.0000") : null;
  return {
    nextPostingDate: next,
    estimatedInterest: estimated,
    projectedBalance: fromCents(remaining + toCents(estimated)),
    ratePercent,
    note: "Estimate based on the remaining balance after this payment and current interest settings. Actual posting uses the recorded balance on the posting date.",
  };
}
