import { createAdminClient } from "@/lib/supabase/admin";
import { requireOwner } from "@/lib/auth/session";
import { ensureDefaultCategories } from "@/lib/data/categories";
import DebtForm from "@/components/debts/DebtForm";

export default async function NewDebtPage() {
  const { profile } = await requireOwner();
  const admin = createAdminClient();
  await ensureDefaultCategories(admin, profile.id);
  const { data: categories } = await admin.from("debt_categories").select("id,name").eq("owner_id", profile.id).order("name");
  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Debt Register</p>
          <h1>Add Debt</h1>
          <p>Record a new loan or financial obligation.</p>
        </div>
      </div>
      <div className="card">
        <div className="card-header">Debt Information</div>
        <div className="card-body">
          <DebtForm categories={categories || []} />
        </div>
      </div>
    </div>
  );
}
