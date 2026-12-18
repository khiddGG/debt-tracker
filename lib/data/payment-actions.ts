"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/session";
import { paymentSchema, voidPaymentSchema } from "@/lib/validation/schemas";
import { recordPayment } from "@/lib/data/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { recomputeDebt } from "@/lib/data/debts";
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
    method: v.method,
    referenceNumber: v.reference_number || undefined,
    notes: v.notes || undefined,
    allocationMode: v.allocation_mode,
    manual: { principal: v.manual_principal || "0", interest: v.manual_interest || "0", charge: v.manual_charge || "0" },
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
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "payment", entity_id: parsed.data.payment_id, action: "void", after: { reason: parsed.data.reason } });
  const debtId = data as string;
  revalidatePath("/debts");
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined, message: "Payment voided and balance recalculated." };
}
