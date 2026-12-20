"use server";
import { requireOwner } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaDateString } from "@/lib/dates";
import { toCents, fromCents } from "@/lib/calculations/money";
import { nextAutoDueDate } from "@/lib/calculations/upfront-interest";
import type { ActionResult, PaymentPreview } from "@/types";

export async function getPaymentPreviewAction(input: {
  debtId: string;
  amount: string;
  paymentDate: string;
}): Promise<ActionResult<PaymentPreview>> {
  const { profile } = await requireOwner();
  const admin = createAdminClient();
  const debtId = String(input.debtId || "");
  const paymentDate = String(input.paymentDate || manilaDateString());
  const amountRaw = String(input.amount || "0").trim();

  if (!debtId) return { ok: false, error: "Select a debt." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return { ok: false, error: "Invalid payment date." };
  const amount = /^\d+(\.\d{1,2})?$/.test(amountRaw) ? amountRaw : "0";

  const { data: debt } = await admin.from("debts").select("id,status,borrowed_date,current_balance,due_date").eq("id", debtId).eq("owner_id", profile.id).single();
  if (!debt) return { ok: false, error: "Debt not found." };

  const paymentCents = toCents(amount);
  const balanceCents = toCents(debt.current_balance);
  const overpayment = paymentCents > balanceCents;
  const safePayment = overpayment ? balanceCents : (paymentCents < 0n ? 0n : paymentCents);
  const remainingCents = balanceCents - safePayment;
  const paymentAmount = fromCents(safePayment);
  const remainingBalance = fromCents(remainingCents);
  const nextDueDate = nextAutoDueDate({
    borrowedDate: debt.borrowed_date,
    paymentDate: manilaDateString(),
    currentBalance: String(debt.current_balance),
    paymentAmount,
  });

  return {
    ok: true,
    data: {
      currentBalance: String(debt.current_balance),
      paymentAmount,
      remainingBalance,
      nextDueDate,
      note: overpayment
        ? "Payment exceeds current outstanding balance."
        : "This is a system-generated tracking reminder, not a creditor-confirmed contractual deadline.",
      overpayment,
    },
  };
}
