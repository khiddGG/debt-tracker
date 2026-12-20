"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/session";
import { paymentSchema, voidPaymentSchema } from "@/lib/validation/schemas";
import { recordPayment } from "@/lib/data/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaDateString, nextMonthlyAnniversary } from "@/lib/dates";
import type { ActionResult } from "@/types";

export async function recordPaymentAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const raw = Object.fromEntries(formData.entries());
  const parsed = paymentSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    return { ok: false, error: "Please correct the payment form.", fieldErrors: flat.fieldErrors as Record<string, string[]> };
  }
  const v = parsed.data;
  const res = await recordPayment({
    ownerId: profile.id,
    debtId: v.debt_id,
    amount: Number(v.amount).toFixed(2),
    paymentDate: v.payment_date,
    notes: v.notes || undefined,
    submissionKey: v.submission_key || undefined,
  });
  if (!res.ok) return res;
  revalidatePath("/debts");
  revalidatePath(`/debts/${v.debt_id}`);
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return { ok: true, data: undefined, message: "Payment recorded." };
}

export async function voidPaymentAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = voidPaymentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: "A reason is required to void a payment." };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("void_payment_atomic", {
    p_owner_id: profile.id,
    p_payment_id: parsed.data.payment_id,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, error: error.message };
  const debtId = data as string;
  const { data: debt } = await admin.from("debts").select("id,borrowed_date,current_balance,status,interest_model,next_due_date").eq("id", debtId).eq("owner_id", profile.id).single();
  if (debt && (debt as any).interest_model === "upfront_once" && debt.borrowed_date) {
    const balance = Number(debt.current_balance || 0);
    const nextDue = balance > 0 ? nextMonthlyAnniversary(String(debt.borrowed_date), manilaDateString()) : null;
    const dueUpdate: any = { due_date: nextDue, status: balance > 0 ? "active" : "fully_paid" };
    if ("next_due_date" in (debt as any)) dueUpdate.next_due_date = nextDue;
    await admin.from("debts").update(dueUpdate).eq("id", debtId).eq("owner_id", profile.id);
  }
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "payment", entity_id: parsed.data.payment_id, action: "void", after: { reason: parsed.data.reason } });
  revalidatePath("/debts");
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return { ok: true, data: undefined, message: "Payment voided and balance recalculated." };
}
