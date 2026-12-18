import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { createIncomeAction, deleteIncomeAction } from "@/lib/data/finance-actions";
import { SimpleForm } from "@/components/forms/SimpleForm";
import { ConfirmSubmitButton } from "@/components/forms/ConfirmSubmitButton";

export default async function IncomePage() {
  const { supabase, profile } = await requireOwner();
  const { data: incomes } = await supabase.from("incomes").select("*").eq("owner_id", profile.id).order("received_date", { ascending: false });
  const total = (incomes || []).reduce((sum: number, item: any) => sum + Number(item.amount), 0);

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Cash inflow</p>
          <h1>Income</h1>
          <p>Record income sources and monitor totals.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile positive"><div className="metric-label">Total Income</div><div className="metric-value money">{formatPHPServer(total)}</div><div className="metric-meta">All recorded entries</div></div>
        <div className="metric-tile"><div className="metric-label">Records</div><div className="metric-value">{(incomes || []).length}</div><div className="metric-meta">Income entries</div></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header">Add Income</div>
            <div className="card-body">
              <SimpleForm actionFn={createIncomeAction} submitLabel="Add Income" fields={<>
                <div className="col-12"><label className="form-label required" htmlFor="source">Income Source</label><input className="form-control" id="source" name="source" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="category">Category</label><input className="form-control" id="category" name="category" placeholder="Salary, Allowance, Freelance, Other" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="amount">Amount (PHP)</label><input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="received_date">Date Received</label><input className="form-control" id="received_date" name="received_date" type="date" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="notes">Notes</label><textarea className="form-control" id="notes" name="notes" rows={2} /></div>
              </>} />
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header d-flex justify-content-between align-items-center"><span>Income Records</span><span className="money text-accent">{formatPHPServer(total)}</span></div>
            <div className="card-body p-0">
              {!incomes || incomes.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No income records</div><p>Add income entries to track cash inflow.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th>Date</th><th>Source</th><th>Category</th><th className="amount">Amount</th><th className="amount">Action</th></tr></thead>
                    <tbody>
                      {incomes.map((item: any) => (
                        <tr key={item.id}>
                          <td data-label="Date">{formatDate(item.received_date)}</td>
                          <td data-label="Source"><div className="table-title">{item.source}</div></td>
                          <td data-label="Category">{item.category}</td>
                          <td data-label="Amount" className="amount money">{formatPHPServer(item.amount)}</td>
                          <td data-label="Action" className="actions-cell">
                            <div className="table-actions">
                              <form action={async (formData: FormData) => { "use server"; await deleteIncomeAction(formData); }}>
                                <input type="hidden" name="id" value={item.id} />
                                <ConfirmSubmitButton message="Delete this income record? This cannot be undone.">Delete</ConfirmSubmitButton>
                              </form>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
