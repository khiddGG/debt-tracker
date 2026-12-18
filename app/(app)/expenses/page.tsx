import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { createExpenseAction, deleteExpenseAction } from "@/lib/data/finance-actions";
import { SimpleForm } from "@/components/forms/SimpleForm";
import { ConfirmSubmitButton } from "@/components/forms/ConfirmSubmitButton";

export default async function ExpensesPage() {
  const { supabase, profile } = await requireOwner();
  const [{ data: expenses }, { data: categories }] = await Promise.all([
    supabase.from("expenses").select("*, expense_categories(name)").eq("owner_id", profile.id).order("expense_date", { ascending: false }),
    supabase.from("expense_categories").select("id,name").eq("owner_id", profile.id).order("name"),
  ]);
  const total = (expenses || []).reduce((sum: number, item: any) => sum + Number(item.amount), 0);

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Cash outflow</p>
          <h1>Expenses</h1>
          <p>Track spending and categorize expenses.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile danger"><div className="metric-label">Total Expenses</div><div className="metric-value money">{formatPHPServer(total)}</div><div className="metric-meta">All recorded entries</div></div>
        <div className="metric-tile"><div className="metric-label">Records</div><div className="metric-value">{(expenses || []).length}</div><div className="metric-meta">Expense entries</div></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header">Add Expense</div>
            <div className="card-body">
              <SimpleForm actionFn={createExpenseAction} submitLabel="Add Expense" fields={<>
                <div className="col-12"><label className="form-label required" htmlFor="name">Expense Name</label><input className="form-control" id="name" name="name" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="category_id">Category</label><select className="form-select" id="category_id" name="category_id" defaultValue=""><option value="">Select category</option>{(categories || []).map((category: any) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
                <div className="col-12"><label className="form-label" htmlFor="new_category">Or New Category</label><input className="form-control" id="new_category" name="new_category" placeholder="Optional new category" /></div>
                <div className="col-12"><label className="form-label required" htmlFor="amount">Amount (PHP)</label><input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="expense_date">Date</label><input className="form-control" id="expense_date" name="expense_date" type="date" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="payment_method">Payment Method</label><select className="form-select" id="payment_method" name="payment_method"><option>Cash</option><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Other</option></select></div>
                <div className="col-12"><label className="form-label" htmlFor="notes">Notes</label><textarea className="form-control" id="notes" name="notes" rows={2} /></div>
              </>} />
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header d-flex justify-content-between align-items-center"><span>Expense Records</span><span className="money text-danger-custom">{formatPHPServer(total)}</span></div>
            <div className="card-body p-0">
              {!expenses || expenses.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No expense records</div><p>Add expenses to track spending.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th>Date</th><th>Name</th><th>Category</th><th>Method</th><th className="amount">Amount</th><th className="amount">Action</th></tr></thead>
                    <tbody>
                      {expenses.map((item: any) => (
                        <tr key={item.id}>
                          <td data-label="Date">{formatDate(item.expense_date)}</td>
                          <td data-label="Name"><div className="table-title">{item.name}</div></td>
                          <td data-label="Category">{item.expense_categories?.name || "Uncategorized"}</td>
                          <td data-label="Method">{item.payment_method || "-"}</td>
                          <td data-label="Amount" className="amount money">{formatPHPServer(item.amount)}</td>
                          <td data-label="Action" className="actions-cell">
                            <div className="table-actions">
                              <form action={async (formData: FormData) => { "use server"; await deleteExpenseAction(formData); }}>
                                <input type="hidden" name="id" value={item.id} />
                                <ConfirmSubmitButton message="Delete this expense record? This cannot be undone.">Delete</ConfirmSubmitButton>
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
