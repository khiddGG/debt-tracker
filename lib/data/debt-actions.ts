"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { debtSchema, debtUpdateSchema } from "@/lib/validation/schemas";
import { manilaDateString } from "@/lib/dates";
import { recomputeDebt } from "@/lib/data/debts";
import { upfrontInterestAmount, initialTotalOwed, firstDueDate } from "@/lib/calculations/upfront-interest";
import type { ActionResult } from "@/types";

function fieldErrors(error: any) {
  const flat = error.flatten?.();
  return { ok: false as const, error: "Please correct the highlighted fields.", fieldErrors: flat?.fieldErrors ?? {} };
}

export async function createDebtAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { profile } = await requireOwner();
  const raw = Object.fromEntries(formData.entries());
  const parsed = debtSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error);
  const v = parsed.data;

  const principal = Number(v.principal_original).toFixed(2);
  const rate = v.interest_type === "percentage" ? (v.rate_percent || "0") : null;
  const upfrontInterest = upfrontInterestAmount({
    principal,
    interestType: v.interest_type,
    ratePercent: rate,
    fixedAmount: v.fixed_amount || null,
  });
  const totalOwed = initialTotalOwed(principal, upfrontInterest);
  const nextDue = firstDueDate(v.borrowed_date);
  const debtName = (v.name && v.name.trim()) ? v.name.trim() : `${v.creditor_name.trim()} Debt`;

  const admin = createAdminClient();
  const basePayload: any = {
    owner_id: profile.id,
    category_id: v.category_id || null,
    name: debtName,
    creditor_name: v.creditor_name.trim(),
    principal_original: principal,
    principal_remaining: totalOwed, // legacy column; recompute/logic will keep balance accurate
    current_balance: totalOwed,
    borrowed_date: v.borrowed_date,
    due_date: nextDue,
    next_due_date: nextDue,
    status: v.status === "fully_paid" ? "fully_paid" : "active",
    notes: v.notes || null,
    interest_model: "upfront_once",
    interest_rate_percent: v.interest_type === "percentage" ? rate : null,
    upfront_interest_amount: upfrontInterest,
  };
  let { data: debt, error } = await admin.from("debts").insert(basePayload).select("id").single();
  if (error && /(next_due_date|interest_model|interest_rate_percent|upfront_interest_amount)/.test(error.message)) {
    const legacy = { ...basePayload };
    delete legacy.next_due_date; delete legacy.interest_model; delete legacy.interest_rate_percent; delete legacy.upfront_interest_amount;
    ({ data: debt, error } = await admin.from("debts").insert(legacy).select("id").single());
  }
  if (error || !debt) return { ok: false, error: error?.message || "Failed to create debt." };

  // Record upfront interest as a fixed debt charge (one-time) so existing balance logic includes it.
  if (v.interest_type === "percentage" && Number(upfrontInterest) > 0) {
    await admin.from("debt_charges").insert({
      debt_id: debt.id,
      owner_id: profile.id,
      charge_type: "Upfront Interest",
      amount: upfrontInterest,
      charge_date: v.borrowed_date,
      notes: `One-time upfront interest (${Number(rate)}%)`,
      is_void: false,
    });
  }

  // No recurring interest rule/schedule is required for new upfront model.
  await admin.from("audit_logs").insert({
    owner_id: profile.id, entity_type: "debt", entity_id: debt.id, action: "create",
    after: { creditor: v.creditor_name, principal, rate, upfront_interest: upfrontInterest, total_owed: totalOwed, next_due_date: nextDue, model: "upfront_once" }
  });

  await recomputeDebt(debt.id, profile.id);
  revalidatePath("/debts");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  redirect(`/debts/${debt.id}`);
}

export async function updateDebtAction(debtId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const raw = Object.fromEntries(formData.entries());
  const parsed = debtUpdateSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { data: before } = await admin.from("debts").select("*").eq("id", debtId).eq("owner_id", profile.id).single();
  if (!before) return { ok: false, error: "Debt not found." };

  // Preserve financial history/model; only allow safe metadata edits.
  const payload: any = {
    category_id: v.category_id || null,
    name: before.name,
    creditor_name: v.creditor_name.trim(),
    status: v.status,
    notes: v.notes || null,
  };
  const { error } = await admin.from("debts").update(payload).eq("id", debtId).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };

  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "debt", entity_id: debtId, action: "update", before, after: payload });
  await recomputeDebt(debtId, profile.id);
  revalidatePath("/debts");
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return { ok: true, data: undefined, message: "Debt updated." };
}

export async function archiveDebtAction(debtId: string): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const admin = createAdminClient();
  const { error } = await admin.from("debts").update({ status: "archived" }).eq("id", debtId).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "debt", entity_id: debtId, action: "archive", after: { status: "archived" } });
  revalidatePath("/debts");
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

export async function addChargeAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const debtId = String(formData.get("debt_id") || "");
  const chargeType = String(formData.get("charge_type") || "").trim();
  const amount = String(formData.get("amount") || "");
  const chargeDate = String(formData.get("charge_date") || manilaDateString());
  const notes = String(formData.get("notes") || "");
  if (!debtId || !chargeType) return { ok: false, error: "Charge type is required." };
  if (!amount || Number(amount) <= 0) return { ok: false, error: "Amount must be greater than 0." };
  const admin = createAdminClient();
  const { error } = await admin.from("debt_charges").insert({ debt_id: debtId, owner_id: profile.id, charge_type: chargeType, amount: Number(amount).toFixed(2), charge_date: chargeDate, notes: notes || null });
  if (error) return { ok: false, error: error.message };
  await recomputeDebt(debtId, profile.id);
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "debt_charge", entity_id: debtId, action: "create", after: { chargeType, amount } });
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/dashboard");
  return { ok: true, data: undefined, message: "Charge added." };
}

export async function updateScheduleAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const debtId = String(formData.get("debt_id") || "");
  const nextDueDate = String(formData.get("next_due_date") || "");
  if (!debtId) return { ok: false, error: "Debt not found." };
  if (!nextDueDate) return { ok: false, error: "Next due date is required." };
  const admin = createAdminClient();
  const { error } = await admin.from("debts").update({ due_date: nextDueDate, next_due_date: nextDueDate }).eq("id", debtId).eq("owner_id", profile.id);
  if (error) {
    const legacy = await admin.from("debts").update({ due_date: nextDueDate }).eq("id", debtId).eq("owner_id", profile.id);
    if (legacy.error) return { ok: false, error: legacy.error.message };
  }
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "debt", entity_id: debtId, action: "update_due_date", after: { next_due_date: nextDueDate } });
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/debts");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined, message: "Next due date updated." };
}
