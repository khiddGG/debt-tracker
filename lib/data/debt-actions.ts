"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { debtSchema } from "@/lib/validation/schemas";
import { manilaDateString } from "@/lib/dates";
import { recomputeDebt, accrueInterestForDebt } from "@/lib/data/debts";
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

  // interest validation
  if (v.interest_type === "percentage" && (!v.rate_percent || Number(v.rate_percent) < 0)) {
    return { ok: false, error: "Interest rate is required for percentage interest." };
  }
  if (v.interest_type === "fixed_amount" && (!v.fixed_amount || Number(v.fixed_amount) < 0)) {
    return { ok: false, error: "Fixed interest amount is required for fixed amount interest." };
  }

  const admin = createAdminClient();
  const principal = Number(v.principal_original).toFixed(2);
  const { data: debt, error } = await admin.from("debts").insert({
    owner_id: profile.id,
    category_id: v.category_id || null,
    name: v.name.trim(),
    creditor_name: v.creditor_name.trim(),
    principal_original: principal,
    principal_remaining: principal,
    current_balance: principal,
    borrowed_date: v.borrowed_date,
    due_date: v.due_date || null,
    status: v.status,
    notes: v.notes || null,
  }).select("id").single();
  if (error || !debt) return { ok: false, error: error?.message || "Failed to create debt." };

  // interest rule
  if (v.interest_type !== "none") {
    const { error: irErr } = await admin.from("interest_rules").insert({
      debt_id: debt.id,
      owner_id: profile.id,
      interest_type: v.interest_type,
      rate_percent: v.interest_type === "percentage" ? v.rate_percent : null,
      fixed_amount: v.interest_type === "fixed_amount" ? v.fixed_amount : null,
      frequency: v.frequency,
      calculation_base: v.calculation_base,
      calculation_method: v.calculation_method,
      start_date: v.interest_start_date || v.borrowed_date,
      is_active: true,
    });
    if (irErr) return { ok: false, error: irErr.message };
  } else {
    await admin.from("interest_rules").insert({
      debt_id: debt.id, owner_id: profile.id, interest_type: "none", frequency: v.frequency || "monthly",
      calculation_base: v.calculation_base || "original_principal", calculation_method: v.calculation_method || "simple",
      start_date: v.interest_start_date || v.borrowed_date, is_active: true,
    });
  }

  // schedule
  if (v.schedule_type) {
    const nextDue = v.schedule_next_due_date || v.due_date || v.borrowed_date;
    await admin.from("payment_schedules").insert({
      debt_id: debt.id,
      owner_id: profile.id,
      schedule_type: v.schedule_type,
      amount_due: v.schedule_amount_due ? Number(v.schedule_amount_due).toFixed(2) : null,
      next_due_date: nextDue,
      is_active: true,
    });
  }

  await admin.from("audit_logs").insert({
    owner_id: profile.id, entity_type: "debt", entity_id: debt.id, action: "create", after: { name: v.name, creditor: v.creditor_name, principal }
  });

  await accrueInterestForDebt(debt.id, profile.id);
  await recomputeDebt(debt.id, profile.id);
  revalidatePath("/debts");
  revalidatePath("/dashboard");
  redirect(`/debts/${debt.id}`);
}

export async function updateDebtAction(debtId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const raw = Object.fromEntries(formData.entries());
  const parsed = debtSchema.safeParse(raw);
  if (!parsed.success) return fieldErrors(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { data: before } = await admin.from("debts").select("*").eq("id", debtId).eq("owner_id", profile.id).single();
  if (!before) return { ok: false, error: "Debt not found." };

  const { error } = await admin.from("debts").update({
    category_id: v.category_id || null,
    name: v.name.trim(),
    creditor_name: v.creditor_name.trim(),
    borrowed_date: v.borrowed_date,
    due_date: v.due_date || null,
    status: v.status,
    notes: v.notes || null,
  }).eq("id", debtId).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };

  // replace active interest rule (keep history by deactivating)
  await admin.from("interest_rules").update({ is_active: false }).eq("debt_id", debtId).eq("owner_id", profile.id).eq("is_active", true);
  await admin.from("interest_rules").insert({
    debt_id: debtId, owner_id: profile.id,
    interest_type: v.interest_type,
    rate_percent: v.interest_type === "percentage" ? v.rate_percent : null,
    fixed_amount: v.interest_type === "fixed_amount" ? v.fixed_amount : null,
    frequency: v.frequency,
    calculation_base: v.calculation_base,
    calculation_method: v.calculation_method,
    start_date: v.interest_start_date || v.borrowed_date,
    is_active: true,
  });

  await admin.from("payment_schedules").update({ is_active: false }).eq("debt_id", debtId).eq("owner_id", profile.id);
  if (v.schedule_type) {
    await admin.from("payment_schedules").insert({
      debt_id: debtId, owner_id: profile.id, schedule_type: v.schedule_type,
      amount_due: v.schedule_amount_due ? Number(v.schedule_amount_due).toFixed(2) : null,
      next_due_date: v.schedule_next_due_date || v.due_date || v.borrowed_date,
      is_active: true,
    });
  }

  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "debt", entity_id: debtId, action: "update", before, after: v });
  await accrueInterestForDebt(debtId, profile.id);
  await recomputeDebt(debtId, profile.id);
  revalidatePath("/debts");
  revalidatePath(`/debts/${debtId}`);
  revalidatePath("/dashboard");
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
