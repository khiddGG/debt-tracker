import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { manilaDateString } from "@/lib/dates";
import { generateDueInterestPeriods, type InterestRuleForPosting } from "@/lib/calculations/interest";
import type { InterestRule } from "@/types";

export async function getOwner() {
  return requireOwner();
}

export async function getDebtById(id: string) {
  const { supabase, profile } = await requireOwner();
  const { data, error } = await supabase.from("debts").select("*, debt_categories(name), interest_rules(*), debt_charges(*), payment_schedules(*)").eq("id", id).eq("owner_id", profile.id).single();
  if (error) return null;
  return data;
}

type PostingResult = { inserted: number; skipped: number; debtId: string; error?: string };

export async function postDueInterestForDebt(debtId: string, ownerId: string, asOfDate = manilaDateString()): Promise<PostingResult> {
  const admin = createAdminClient();
  const { data: debt, error: debtError } = await admin.from("debts").select("*").eq("id", debtId).eq("owner_id", ownerId).single();
  if (debtError || !debt) return { inserted: 0, skipped: 0, debtId, error: debtError?.message || "Debt not found" };
  if ((debt as any).interest_model === "upfront_once" || debt.status === "archived" || debt.status === "fully_paid") {
    await recomputeDebt(debtId, ownerId).catch(() => null);
    return { inserted: 0, skipped: 0, debtId };
  }

  const [{ data: rules }, { data: entries }, { data: charges }, { data: payments }, { data: allocations }] = await Promise.all([
    admin.from("interest_rules").select("*").eq("debt_id", debtId).eq("owner_id", ownerId).eq("is_active", true),
    admin.from("interest_entries").select("id,rule_id,amount,period_start,period_end,billing_period,posted_date,is_void").eq("debt_id", debtId).eq("owner_id", ownerId),
    admin.from("debt_charges").select("amount,charge_date,is_void").eq("debt_id", debtId).eq("owner_id", ownerId),
    admin.from("payments").select("id,payment_date,voided_at").eq("debt_id", debtId).eq("owner_id", ownerId),
    admin.from("payment_allocations").select("payment_id,allocation_type,amount").eq("debt_id", debtId).eq("owner_id", ownerId),
  ]);

  const allocsByPayment = new Map<string, { allocation_type: "principal" | "interest" | "charge"; amount: string }[]>();
  for (const alloc of allocations || []) {
    const list = allocsByPayment.get(alloc.payment_id) || [];
    list.push({ allocation_type: alloc.allocation_type, amount: String(alloc.amount) });
    allocsByPayment.set(alloc.payment_id, list);
  }

  const existingBillingPeriods = new Set(
    (entries || []).filter((entry: any) => !entry.is_void && entry.billing_period).map((entry: any) => String(entry.billing_period))
  );

  const due = generateDueInterestPeriods({
    debt: { status: String(debt.status), principal_original: String(debt.principal_original) },
    rules: ((rules || []) as InterestRule[]).map((rule) => ({
      id: rule.id,
      interest_type: rule.interest_type,
      rate_percent: rule.rate_percent === null ? null : String(rule.rate_percent),
      fixed_amount: rule.fixed_amount === null ? null : String(rule.fixed_amount),
      frequency: rule.frequency,
      calculation_base: rule.calculation_base,
      calculation_method: rule.calculation_method,
      start_date: rule.start_date,
      monthly_posting_day: Number((rule as any).monthly_posting_day || 1),
      is_active: rule.is_active,
    } as InterestRuleForPosting)),
    entries: (entries || []).map((entry: any) => ({
      amount: String(entry.amount),
      period_end: String(entry.period_end),
      posted_date: entry.posted_date ? String(entry.posted_date) : null,
      is_void: !!entry.is_void,
    })),
    charges: (charges || []).map((charge: any) => ({
      amount: String(charge.amount),
      charge_date: String(charge.charge_date),
      is_void: !!charge.is_void,
    })),
    payments: (payments || []).map((payment: any) => ({
      payment_date: String(payment.payment_date),
      voided_at: payment.voided_at,
      allocations: allocsByPayment.get(payment.id) || [],
    })),
    existingBillingPeriods,
    asOfDate,
  });

  if (due.length === 0) {
    await recomputeDebt(debtId, ownerId).catch(() => null);
    return { inserted: 0, skipped: 0, debtId };
  }

  const payload = due.map((period) => {
    const rule = (rules || []).find((r: any) => r.is_active && r.interest_type !== "none");
    return {
      debt_id: debtId,
      rule_id: rule?.id ?? null,
      period_start: period.period_start,
      period_end: period.period_end,
      amount: period.amount,
      billing_period: period.billing_period,
      previous_balance: period.previous_balance,
      rate_percent: period.rate_percent,
      new_balance: period.new_balance,
      posted_date: period.posting_date,
      calculation_method: period.calculation_method,
      posting_type: period.posting_type,
    };
  });

  const { data, error } = await admin.rpc("post_interest_entries_atomic", {
    p_owner_id: ownerId,
    p_entries: payload,
  });

  if (error) {
    await admin.from("audit_logs").insert({
      owner_id: ownerId,
      entity_type: "interest_entry",
      entity_id: debtId,
      action: "post_error",
      after: { message: error.message, asOfDate, count: payload.length },
    });
    return { inserted: 0, skipped: payload.length, debtId, error: error.message };
  }

  return { inserted: Number(data || 0), skipped: Math.max(payload.length - Number(data || 0), 0), debtId };
}

export async function postDueInterestForOwner(ownerId: string, asOfDate = manilaDateString()) {
  const admin = createAdminClient();
  const { data: debts, error } = await admin.from("debts").select("id,status").eq("owner_id", ownerId).in("status", ["active", "overdue"]);
  if (error) throw error;
  const results: PostingResult[] = [];
  for (const debt of debts || []) {
    results.push(await postDueInterestForDebt(debt.id, ownerId, asOfDate));
  }
  return {
    inserted: results.reduce((sum, r) => sum + r.inserted, 0),
    skipped: results.reduce((sum, r) => sum + r.skipped, 0),
    debts: results.length,
    errors: results.filter((r) => r.error).map((r) => ({ debtId: r.debtId, error: r.error })),
  };
}

export async function recomputeDebt(debtId: string, ownerId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("recompute_debt_balance", { p_debt_id: debtId, p_owner_id: ownerId });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
