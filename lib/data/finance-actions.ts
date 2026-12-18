"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { incomeSchema, expenseSchema, budgetSchema, savingsGoalSchema, savingsTxSchema } from "@/lib/validation/schemas";
import type { ActionResult } from "@/types";

function err(e: any): ActionResult { return { ok: false, error: e?.flatten ? "Please correct the highlighted fields." : (e?.message || "Invalid input."), fieldErrors: e?.flatten?.()?.fieldErrors }; }

export async function createIncomeAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = incomeSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return err(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { error } = await admin.from("incomes").insert({ owner_id: profile.id, source: v.source.trim(), category: v.category.trim(), amount: Number(v.amount).toFixed(2), received_date: v.received_date, notes: v.notes || null });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/income"); revalidatePath("/dashboard"); revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Income recorded." };
}

export async function deleteIncomeAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const id = String(formData.get("id") || "");
  const admin = createAdminClient();
  const { error } = await admin.from("incomes").delete().eq("id", id).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/income"); revalidatePath("/dashboard"); revalidatePath("/reports");
  return { ok: true, data: undefined };
}

export async function createExpenseAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return err(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  let categoryId = v.category_id || null;
  if (!categoryId && v.new_category) {
    const { data: cat } = await admin.from("expense_categories").upsert({ owner_id: profile.id, name: v.new_category.trim() }, { onConflict: "owner_id,name" }).select("id").single();
    categoryId = cat?.id || null;
  }
  const { error } = await admin.from("expenses").insert({ owner_id: profile.id, category_id: categoryId, name: v.name.trim(), amount: Number(v.amount).toFixed(2), expense_date: v.expense_date, payment_method: v.payment_method || null, notes: v.notes || null });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/expenses"); revalidatePath("/dashboard"); revalidatePath("/reports"); revalidatePath("/budgets");
  return { ok: true, data: undefined, message: "Expense recorded." };
}

export async function deleteExpenseAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const id = String(formData.get("id") || "");
  const admin = createAdminClient();
  const { error } = await admin.from("expenses").delete().eq("id", id).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/expenses"); revalidatePath("/dashboard"); revalidatePath("/reports");
  return { ok: true, data: undefined };
}

export async function createBudgetAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = budgetSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return err(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { error } = await admin.from("budgets").upsert({ owner_id: profile.id, month: v.month, category: v.category.trim(), amount: Number(v.amount).toFixed(2), notes: v.notes || null }, { onConflict: "owner_id,month,category" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/budgets"); revalidatePath("/dashboard"); revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Budget saved." };
}

export async function deleteBudgetAction(formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const id = String(formData.get("id") || "");
  const admin = createAdminClient();
  const { error } = await admin.from("budgets").delete().eq("id", id).eq("owner_id", profile.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/budgets"); revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

export async function createSavingsGoalAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = savingsGoalSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return err(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { error } = await admin.from("savings_goals").insert({ owner_id: profile.id, name: v.name.trim(), target_amount: Number(v.target_amount).toFixed(2), current_amount: "0.00", target_date: v.target_date || null, notes: v.notes || null });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/savings"); revalidatePath("/dashboard");
  return { ok: true, data: undefined, message: "Savings goal created." };
}

export async function addSavingsTxAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const parsed = savingsTxSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return err(parsed.error);
  const v = parsed.data;
  const admin = createAdminClient();
  const { data: goal } = await admin.from("savings_goals").select("id,current_amount").eq("id", v.goal_id).eq("owner_id", profile.id).single();
  if (!goal) return { ok: false, error: "Savings goal not found." };
  const delta = Number(v.amount);
  const next = v.transaction_type === "deposit" ? Number(goal.current_amount) + delta : Number(goal.current_amount) - delta;
  if (next < 0) return { ok: false, error: "Withdrawal exceeds current savings amount." };
  const { error: txErr } = await admin.from("savings_transactions").insert({ goal_id: v.goal_id, owner_id: profile.id, amount: Number(v.amount).toFixed(2), transaction_date: v.transaction_date, transaction_type: v.transaction_type, notes: v.notes || null });
  if (txErr) return { ok: false, error: txErr.message };
  const { error: upErr } = await admin.from("savings_goals").update({ current_amount: next.toFixed(2) }).eq("id", v.goal_id).eq("owner_id", profile.id);
  if (upErr) return { ok: false, error: upErr.message };
  revalidatePath("/savings"); revalidatePath("/dashboard"); revalidatePath("/reports");
  return { ok: true, data: undefined, message: "Savings transaction recorded." };
}
