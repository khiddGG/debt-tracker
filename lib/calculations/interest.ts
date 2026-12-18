import { addPeriod, isOnOrBefore, manilaDateString } from "@/lib/dates";
import { fromCents, percentOf, toCents } from "@/lib/calculations/money";
import type { InterestRule } from "@/types";

export interface InterestPeriod {
  period_start: string;
  period_end: string;
  amount: string;
}

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysBetweenISO(start: string, next: string): number {
  const a = new Date(`${start}T00:00:00Z`).getTime();
  const b = new Date(`${next}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((b - a) / 86400000));
}

export function calculatePeriodInterest(args: {
  rule: Pick<InterestRule, "interest_type" | "rate_percent" | "fixed_amount" | "calculation_base" | "calculation_method">;
  principalOriginal: string;
  principalRemaining: string;
  outstandingBeforeThisPeriod: string;
}): string {
  const { rule, principalOriginal, principalRemaining, outstandingBeforeThisPeriod } = args;
  if (rule.interest_type === "none") return "0.00";

  const baseAmount =
    rule.calculation_method === "compounded"
      ? outstandingBeforeThisPeriod
      : rule.calculation_base === "remaining_principal"
        ? principalRemaining
        : principalOriginal;

  if (rule.interest_type === "fixed_amount") {
    const amt = rule.fixed_amount ?? "0.00";
    const c = toCents(amt);
    return fromCents(c < 0n ? 0n : c);
  }

  const rate = rule.rate_percent ?? "0";
  const raw = percentOf(baseAmount, rate);
  const c = toCents(raw);
  return fromCents(c < 0n ? 0n : c);
}

export function generateDueInterestPeriods(args: {
  rule: Pick<InterestRule, "id" | "interest_type" | "rate_percent" | "fixed_amount" | "frequency" | "calculation_base" | "calculation_method" | "start_date" | "is_active">;
  principalOriginal: string;
  principalRemaining: string;
  existingPeriodKeys: Set<string>;
  asOfDate?: string;
  outstandingForCompounding?: string;
}): InterestPeriod[] {
  const { rule, principalOriginal, principalRemaining, existingPeriodKeys } = args;
  const asOf = args.asOfDate ?? manilaDateString();
  if (!rule.is_active || rule.interest_type === "none") return [];

  const periods: InterestPeriod[] = [];
  let cursor = rule.start_date;
  let outstanding = args.outstandingForCompounding ?? principalOriginal;

  if (rule.frequency === "one_time") {
    const periodStart = rule.start_date;
    const periodEnd = rule.start_date;
    if (isOnOrBefore(periodEnd, asOf)) {
      const key = `${periodStart}|${periodEnd}`;
      if (!existingPeriodKeys.has(key)) {
        const amount = calculatePeriodInterest({ rule, principalOriginal, principalRemaining, outstandingBeforeThisPeriod: outstanding });
        if (toCents(amount) > 0n) periods.push({ period_start: periodStart, period_end: periodEnd, amount });
      }
    }
    return periods;
  }

  const maxIterations = 600;
  for (let i = 0; i < maxIterations; i++) {
    const next = addPeriod(cursor, rule.frequency);
    // period is [cursor, next) ; accrue when boundary reached
    if (!isOnOrBefore(next, asOf)) break;
    const periodStart = cursor;
    const periodEnd = addDaysISO(next, -1);
    const key = `${periodStart}|${periodEnd}`;
    if (!existingPeriodKeys.has(key)) {
      const amount = calculatePeriodInterest({ rule, principalOriginal, principalRemaining, outstandingBeforeThisPeriod: outstanding });
      periods.push({ period_start: periodStart, period_end: periodEnd, amount });
      if (rule.calculation_method === "compounded") {
        outstanding = fromCents(toCents(outstanding) + toCents(amount));
      }
    } else {
      // If already exists and compounding, we cannot know exact amount here; caller should pass outstanding including existing.
      // outstanding is assumed already correct.
    }
    cursor = next;
  }
  return periods;
}
