import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

function csvEscape(v: any) {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, "\"\"")}"`;
  return s;
}
function toCsv(rows: Record<string, any>[]) {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  return [headers.join(","), ...rows.map(r => headers.map(h => csvEscape(r[h])).join(","))].join("\n");
}

export async function GET(request: Request) {
  const { profile } = await requireOwner();
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "debts";
  const from = searchParams.get("from") || "1900-01-01";
  const to = searchParams.get("to") || "2999-12-31";
  const admin = createAdminClient();

  let rows: Record<string, any>[] = [];
  let filename = `${type}.csv`;

  if (type === "debts") {
    const { data } = await admin.from("debts").select("name,creditor_name,principal_original,current_balance,status,borrowed_date,due_date,notes").eq("owner_id", profile.id).order("created_at", { ascending: false });
    rows = (data || []).map((d: any) => ({ name: d.name, creditor: d.creditor_name, principal_original: d.principal_original, current_balance: d.current_balance, status: d.status, borrowed_date: d.borrowed_date, due_date: d.due_date || "", notes: d.notes || "" }));
  } else if (type === "payments") {
    const { data } = await admin.from("payments").select("payment_date,amount,method,reference_number,voided_at,notes,debts(name,creditor_name)").eq("owner_id", profile.id).gte("payment_date", from).lte("payment_date", to).order("payment_date", { ascending: false });
    rows = (data || []).map((p: any) => ({ payment_date: p.payment_date, debt: p.debts?.name || "", creditor: p.debts?.creditor_name || "", amount: p.amount, method: p.method, reference_number: p.reference_number || "", status: p.voided_at ? "voided" : "recorded", notes: p.notes || "" }));
  } else if (type === "interest") {
    const { data } = await admin.from("interest_entries").select("period_start,period_end,amount,is_void,debts(name,creditor_name)").eq("owner_id", profile.id).gte("period_end", from).lte("period_end", to).order("period_end", { ascending: false });
    rows = (data || []).map((i: any) => ({ period_start: i.period_start, period_end: i.period_end, debt: i.debts?.name || "", creditor: i.debts?.creditor_name || "", amount: i.amount, status: i.is_void ? "void" : "accrued" }));
  } else if (type === "income") {
    const { data } = await admin.from("incomes").select("received_date,source,category,amount,notes").eq("owner_id", profile.id).gte("received_date", from).lte("received_date", to).order("received_date", { ascending: false });
    rows = (data || []).map((i: any) => ({ received_date: i.received_date, source: i.source, category: i.category, amount: i.amount, notes: i.notes || "" }));
  } else if (type === "expenses") {
    const { data } = await admin.from("expenses").select("expense_date,name,amount,payment_method,notes,expense_categories(name)").eq("owner_id", profile.id).gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false });
    rows = (data || []).map((e: any) => ({ expense_date: e.expense_date, name: e.name, category: e.expense_categories?.name || "Uncategorized", amount: e.amount, payment_method: e.payment_method || "", notes: e.notes || "" }));
  } else {
    return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
  }

  filename = `${type}-${from}-to-${to}.csv`;
  const csv = toCsv(rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
