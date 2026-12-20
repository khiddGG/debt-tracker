import { formatInTimeZone, toZonedTime } from "date-fns-tz";
import { addDays, addMonths, addYears, endOfMonth, format, isSameDay, parseISO, startOfMonth } from "date-fns";
import { TIMEZONE } from "@/lib/constants";

export function manilaNow(): Date {
  return toZonedTime(new Date(), TIMEZONE);
}

export function manilaDateString(d: Date = new Date()): string {
  return formatInTimeZone(d, TIMEZONE, "yyyy-MM-dd");
}

export function formatDate(d: string | Date, fmt = "MMM d, yyyy"): string {
  const date = typeof d === "string" ? parseISO(d.length === 10 ? `${d}T00:00:00` : d) : d;
  return formatInTimeZone(date, TIMEZONE, fmt);
}

export function formatDateTime(d: string | Date): string {
  const date = typeof d === "string" ? parseISO(d) : d;
  return formatInTimeZone(date, TIMEZONE, "MMM d, yyyy h:mm a");
}

export function addPeriod(date: string | Date, frequency: "one_time" | "monthly" | "yearly" | "weekly" | "biweekly"): string {
  const base = typeof date === "string" ? parseISO(`${date}T00:00:00`) : date;
  let next: Date;
  switch (frequency) {
    case "weekly": next = addDays(base, 7); break;
    case "biweekly": next = addDays(base, 14); break;
    case "monthly": next = addMonths(base, 1); break;
    case "yearly": next = addYears(base, 1); break;
    default: next = base;
  }
  return format(next, "yyyy-MM-dd");
}

export function monthStart(dateStr: string): string {
  return format(startOfMonth(parseISO(`${dateStr}T00:00:00`)), "yyyy-MM-dd");
}
export function monthEnd(dateStr: string): string {
  return format(endOfMonth(parseISO(`${dateStr}T00:00:00`)), "yyyy-MM-dd");
}

export function daysBetween(fromDate: string, toDate: string): number {
  const a = parseISO(`${fromDate}T00:00:00`).getTime();
  const b = parseISO(`${toDate}T00:00:00`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function isOnOrBefore(a: string, b: string): boolean {
  return a <= b;
}
export function isOnOrAfter(a: string, b: string): boolean {
  return a >= b;
}
export function isBeforeDate(a: string, b: string): boolean { return a < b; }
export function isAfterDate(a: string, b: string): boolean { return a > b; }
export function sameDate(a: string, b: string): boolean { return a === b; }

export function nextScheduleDate(fromDate: string, type: "one_time" | "weekly" | "biweekly" | "monthly"): string | null {
  if (type === "one_time") return null;
  return addPeriod(fromDate, type);
}

export function lastDayOfMonth(year: number, month1to12: number): string {
  const d = new Date(Date.UTC(year, month1to12, 0));
  return format(d, "yyyy-MM-dd");
}

export function isLastDayOfMonth(dateStr: string): boolean {
  const d = parseISO(`${dateStr}T00:00:00`);
  return isSameDay(d, endOfMonth(d));
}

export function compareISO(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

function clampDay(year: number, month1: number, day: number) {
  const max = Number(lastDayOfMonth(year, month1).slice(8, 10));
  return Math.min(Math.max(day, 1), max);
}

export function nextMonthlyAnniversary(anchorDate: string, afterDate: string): string {
  const anchor = parseISO(`${anchorDate}T00:00:00`);
  const anchorDay = anchor.getDate();
  let candidate = "";
  for (let i = 0; i < 600; i++) {
    const total = (anchor.getFullYear() * 12 + anchor.getMonth()) + 1 + i;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    const day = clampDay(y, m, anchorDay);
    candidate = format(new Date(y, m - 1, day), "yyyy-MM-dd");
    if (candidate > afterDate) return candidate;
  }
  return candidate;
}

export function initialNextDueDate(borrowedDate: string): string {
  const d = parseISO(`${borrowedDate}T00:00:00`);
  const anchorDay = d.getDate();
  const base = addMonths(new Date(d.getFullYear(), d.getMonth(), 1), 1);
  const y = base.getFullYear();
  const m = base.getMonth() + 1;
  const day = clampDay(y, m, anchorDay);
  return format(new Date(y, m - 1, day), "yyyy-MM-dd");
}
