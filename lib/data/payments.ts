import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { toCents, fromCents } from "@/lib/calculations/money";
import { manilaDateString } from "@/lib/dates";
import { nextAutoDueDate } from "@/lib/calculations/upfront-interest";
import type { ActionResult } from "@/types";

export type AllocationMode = "interest_first" | "principal_first" | "manual";

export async function getDebtBalanceBuckets(debtId: string, ownerId: string) {
  const admin = createAdminClient();
  const { data: debt } = await admin.from("debts").select("*").eq("id", debtId).eq("owner_id", ownerId).single();
  if (!debt) throw new Error("Debt not found");
  const { data: interest } = await admin.from("interest_entries").select("amount").eq("debt_id", debtId).eq("owner_id", ownerId).eq("is_void", false);
  const { data: charges } = await admin.from("debt_charges").select("amount").eq("debt_id", debtId).eq("owner_id", ownerId).eq("is_void", false);
  const { data: allocs } = await admin.from("payment_allocations").select("allocation_type, amount, payments!inner(voided_at)").eq("debt_id", debtId).eq("owner_id", ownerId);
  const validAllocs = (allocs || []).filter((a: any) => !a.payments?.voided_at);

  const totalInterest = (interest || []).reduce((s: bigint, r: any) => s + toCents(r.amount), 0n);
  const totalCharges = (charges || []).reduce((s: bigint, r: any) => s + toCents(r.amount), 0n);
  const paidPrincipal = validAllocs.filter((a: any) => a.allocation_type === "principal").reduce((s: bigint, r: any) => s + toCents(r.amount), 0n);
  const paidInterest = validAllocs.filter((a: any) => a.allocation_type === "interest").reduce((s: bigint, r: any) => s + toCents(r.amount), 0n);
  const paidCharges = validAllocs.filter((a: any) => a.allocation_type === "charge").reduce((s: bigint, r: any) => s + toCents(r.amount), 0n);

  const principalOutstanding = (() => { const v = toCents(debt.principal_original) - paidPrincipal; return v > 0n ? v : 0n; })();
  const interestOutstanding = (() => { const v = totalInterest - paidInterest; return v > 0n ? v : 0n; })();
  const chargesOutstanding = (() => { const v = totalCharges - paidCharges; return v > 0n ? v : 0n; })();
  const totalOutstanding = principalOutstanding + interestOutstanding + chargesOutstanding;

  return {
    debt,
    principalOutstanding: fromCents(principalOutstanding),
    interestOutstanding: fromCents(interestOutstanding),
    chargesOutstanding: fromCents(chargesOutstanding),
    totalOutstanding: fromCents(totalOutstanding),
  };
}

export function computeAllocations(args: {
  amount: string;
  mode: AllocationMode;
  principalOutstanding: string;
  interestOutstanding: string;
  chargesOutstanding: string;
  manual?: { principal?: string; interest?: string; charge?: string };
}): { allocations: { allocation_type: "principal" | "interest" | "charge"; amount: string }[]; error?: string } {
  const amount = toCents(args.amount);
  if (amount <= 0n) return { allocations: [], error: "Payment amount must be greater than 0." };
  const p = toCents(args.principalOutstanding);
  const i = toCents(args.interestOutstanding);
  const c = toCents(args.chargesOutstanding);
  const total = p + i + c;
  if (amount > total) return { allocations: [], error: "Payment exceeds total outstanding balance." };

  if (args.mode === "manual") {
    const mp = toCents(args.manual?.principal || "0");
    const mi = toCents(args.manual?.interest || "0");
    const mc = toCents(args.manual?.charge || "0");
    if (mp < 0n || mi < 0n || mc < 0n) return { allocations: [], error: "Manual allocation amounts cannot be negative." };
    if (mp + mi + mc !== amount) return { allocations: [], error: "Manual allocation total must equal payment amount." };
    if (mp > p) return { allocations: [], error: "Manual principal allocation exceeds outstanding principal." };
    if (mi > i) return { allocations: [], error: "Manual interest allocation exceeds outstanding interest." };
    if (mc > c) return { allocations: [], error: "Manual charge allocation exceeds outstanding charges." };
    const manualAllocs: { allocation_type: "principal" | "interest" | "charge"; amount: string }[] = [
      { allocation_type: "principal", amount: fromCents(mp) },
      { allocation_type: "interest", amount: fromCents(mi) },
      { allocation_type: "charge", amount: fromCents(mc) },
    ];
    return { allocations: manualAllocs.filter((a) => toCents(a.amount) > 0n) };
  }

  let remaining = amount;
  const out: { allocation_type: "principal" | "interest" | "charge"; amount: string }[] = [];
  const order: ("principal" | "interest" | "charge")[] = args.mode === "principal_first"
    ? ["principal", "interest", "charge"]
    : ["interest", "charge", "principal"];
  const buckets = { principal: p, interest: i, charge: c };
  for (const k of order) {
    if (remaining <= 0n) break;
    const take = remaining < buckets[k] ? remaining : buckets[k];
    if (take > 0n) { out.push({ allocation_type: k, amount: fromCents(take) }); remaining -= take; }
  }
  if (remaining !== 0n) return { allocations: [], error: "Allocation could not be completed." };
  return { allocations: out };
}

export async function recordPayment(args: {
  ownerId: string;
  debtId: string;
  amount: string;
  paymentDate: string;
  method?: string;
  referenceNumber?: string;
  notes?: string;
  allocationMode?: AllocationMode;
  manual?: { principal?: string; interest?: string; charge?: string };
  submissionKey?: string;
}): Promise<ActionResult<{ paymentId: string }>> {
  const admin = createAdminClient();
  const buckets = await getDebtBalanceBuckets(args.debtId, args.ownerId);
  const allocationMode = args.allocationMode || "interest_first";
  const { allocations, error } = computeAllocations({
    amount: args.amount,
    mode: allocationMode,
    principalOutstanding: buckets.principalOutstanding,
    interestOutstanding: buckets.interestOutstanding,
    chargesOutstanding: buckets.chargesOutstanding,
    manual: args.manual,
  });
  if (error) return { ok: false, error };
  if (allocations.length === 0) return { ok: false, error: "No allocation could be generated." };

  const rpcArgs: any = {
    p_owner_id: args.ownerId,
    p_debt_id: args.debtId,
    p_amount: Number(args.amount).toFixed(2),
    p_payment_date: args.paymentDate,
    p_method: args.method || "Recorded",
    p_reference_number: args.referenceNumber || "",
    p_notes: args.notes || "",
    p_allocation_mode: allocationMode,
    p_allocations: allocations.map((a: any) => ({ allocation_type: a.allocation_type, amount: a.amount })),
  };
  if (args.submissionKey) rpcArgs.p_submission_key = args.submissionKey;

  let { data, error: rpcErr } = await admin.rpc("apply_payment_atomic", rpcArgs);
  if (rpcErr && args.submissionKey && /submission_key|does not exist|schema cache/i.test(rpcErr.message)) {
    delete rpcArgs.p_submission_key;
    ({ data, error: rpcErr } = await admin.rpc("apply_payment_atomic", rpcArgs));
  }
  if (rpcErr) return { ok: false, error: rpcErr.message };

  const debt = buckets.debt as any;
  if (debt?.interest_model === "upfront_once" && "borrowed_date" in debt) {
    const nextDue = nextAutoDueDate({
      borrowedDate: debt.borrowed_date,
      paymentDate: manilaDateString(),
      currentBalance: buckets.totalOutstanding,
      paymentAmount: args.amount,
    });
    const dueUpdate: any = { due_date: nextDue };
    if ("next_due_date" in debt) dueUpdate.next_due_date = nextDue;
    if (nextDue === null) dueUpdate.status = "fully_paid";
    await admin.from("debts").update(dueUpdate).eq("id", args.debtId).eq("owner_id", args.ownerId);
  }

  await admin.from("audit_logs").insert({
    owner_id: args.ownerId, entity_type: "payment", entity_id: data, action: "create",
    after: { debtId: args.debtId, amount: args.amount, allocationMode, allocations, notes: args.notes || null, submissionKey: args.submissionKey || null }
  });
  return { ok: true, data: { paymentId: data as string } };
}
