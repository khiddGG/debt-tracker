import { addMoney, percentOf, toCents } from "@/lib/calculations/money";
import { initialNextDueDate, nextMonthlyAnniversary } from "@/lib/dates";

export function upfrontInterestAmount(args: {
  principal: string;
  interestType: "none" | "fixed_amount" | "percentage";
  ratePercent?: string | null;
  fixedAmount?: string | null;
}): string {
  if (args.interestType === "percentage") return percentOf(args.principal, args.ratePercent || "0");
  if (args.interestType === "fixed_amount") return args.fixedAmount || "0.00";
  return "0.00";
}

export function initialTotalOwed(principal: string, interestAmount: string): string {
  return addMoney(principal, interestAmount);
}

export function nextAutoDueDate(args: {
  borrowedDate: string;
  paymentDate: string;
  currentBalance: string;
  paymentAmount: string;
}): string | null {
  const remaining = toCents(args.currentBalance) - toCents(args.paymentAmount);
  if (remaining <= 0n) return null;
  return nextMonthlyAnniversary(args.borrowedDate, args.paymentDate);
}

export function firstDueDate(borrowedDate: string): string {
  return initialNextDueDate(borrowedDate);
}
