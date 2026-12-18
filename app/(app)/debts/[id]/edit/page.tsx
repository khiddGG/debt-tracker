import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth/session";
import EditDebtForm from "@/components/debts/EditDebtForm";

export default async function EditDebtPage({ params }: { params: { id: string } }) {
  const { supabase, profile } = await requireOwner();
  const { data: debt } = await supabase.from("debts").select("*").eq("id", params.id).eq("owner_id", profile.id).single();
  if (!debt) notFound();
  const [{ data: rule }, { data: schedule }, { data: categories }] = await Promise.all([
    supabase.from("interest_rules").select("*").eq("debt_id", debt.id).eq("owner_id", profile.id).eq("is_active", true).maybeSingle(),
    supabase.from("payment_schedules").select("*").eq("debt_id", debt.id).eq("owner_id", profile.id).eq("is_active", true).maybeSingle(),
    supabase.from("debt_categories").select("id,name").eq("owner_id", profile.id).order("name"),
  ]);
  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Debt Register</p>
          <h1>Edit Debt</h1>
          <p>Update debt details, interest configuration, and schedule.</p>
        </div>
      </div>
      <div className="card">
        <div className="card-header">Debt Information</div>
        <div className="card-body"><EditDebtForm debt={debt} rule={rule} schedule={schedule} categories={categories || []} /></div>
      </div>
    </div>
  );
}
