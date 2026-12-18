import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { manilaDateString } from "@/lib/dates";
import { generateDueInterestPeriods } from "@/lib/calculations/interest";
import { fromCents, toCents, addMoney, subMoney, cmpMoney } from "@/lib/calculations/money";
import type { Debt, InterestRule } from "@/types";

export async function getOwner() {
  return requireOwner();
}

export async function getDebtById(id: string) {
  const { supabase, profile } = await requireOwner();
  const { data, error } = await supabase.from("debts").select("*, debt_categories(name), interest_rules(*), debt_charges(*), payment_schedules(*)").eq("id", id).eq("owner_id", profile.id).single();
  if (error) return null;
  return data;
}

export async function accrueInterestForDebt(debtId: string, ownerId: string) {
  const admin = createAdminClient();
  const { data: debt } = await admin.from("debts").select("*").eq("id", debtId).eq("owner_id", ownerId).single();
  if (!debt) return { inserted: 0 };
  const { data: rules } = await admin.from("interest_rules").select("*").eq("debt_id", debtId).eq("owner_id", ownerId).eq("is_active", true);
  const { data: existing } = await admin.from("interest_entries").select("period_start, period_end, amount, is_void").eq("debt_id", debtId).eq("owner_id", ownerId);
  const existingKeys = new Set((existing || []).map((e: any) => `${e.period_start}|${e.period_end}`));

  // current balance snapshot for compounding base
  const { data: bal } = await admin.rpc("recompute_debt_balance", { p_debt_id: debtId, p_owner_id: ownerId });
  const balanceRow = Array.isArray(bal) ? bal[0] : bal;
  let inserted = 0;

  for (const rule of (rules || []) as InterestRule[]) {
    if (rule.interest_type === "none") continue;
    const periods = generateDueInterestPeriods({
      rule,
      principalOriginal: String(debt.principal_original),
      principalRemaining: String(balanceRow?.principal_remaining ?? debt.principal_remaining ?? debt.principal_original),
      existingPeriodKeys: existingKeys,
      asOfDate: manilaDateString(),
      outstandingForCompounding: String(balanceRow?.current_balance ?? debt.current_balance ?? debt.principal_original),
    });
    for (const p of periods) {
      const { error } = await admin.from("interest_entries").insert({
        debt_id: debtId,
        owner_id: ownerId,
        rule_id: rule.id,
        period_start: p.period_start,
        period_end: p.period_end,
        amount: p.amount,
      });
      if (!error) {
        inserted++;
        existingKeys.add(`${p.period_start}|${p.period_end}`);
      }
    }
  }
  if (inserted > 0 || !balanceRow) {
    await admin.rpc("recompute_debt_balance", { p_debt_id: debtId, p_owner_id: ownerId });
  }
  return { inserted };
}

export async function recomputeDebt(debtId: string, ownerId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("recompute_debt_balance", { p_debt_id: debtId, p_owner_id: ownerId });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
