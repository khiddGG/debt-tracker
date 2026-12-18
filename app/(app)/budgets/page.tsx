import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { manilaDateString, monthEnd, monthStart } from "@/lib/dates";
import { createBudgetAction, deleteBudgetAction } from "@/lib/data/finance-actions";
import { SimpleForm } from "@/components/forms/SimpleForm";
import { ConfirmSubmitButton } from "@/components/forms/ConfirmSubmitButton";

export default async function BudgetsPage() {
  const { supabase, profile } = await requireOwner();
  const today = manilaDateString();
  const month = monthStart(today);
  const endDate = monthEnd(today);
  const [{ data: budgets }, { data: expenses }, { data: payments }] = await Promise.all([
    supabase.from("budgets").select("*").eq("owner_id", profile.id).order("month", { ascending: false }).order("category"),
    supabase.from("expenses").select("amount,expense_date,expense_categories(name)").eq("owner_id", profile.id).gte("expense_date", month).lte("expense_date", endDate),
    supabase.from("payments").select("amount,payment_date,voided_at").eq("owner_id", profile.id).gte("payment_date", month).lte("payment_date", endDate),
  ]);

  const monthExpenses = expenses || [];
  const monthDebtPayments = (payments || []).filter((payment: any) => !payment.voided_at).reduce((sum: number, payment: any) => sum + Number(payment.amount), 0);
  const currentBudgets = (budgets || []).filter((budget: any) => budget.month === month);
  const totalBudget = currentBudgets.reduce((sum: number, budget: any) => sum + Number(budget.amount), 0);
  const totalSpent = monthExpenses.reduce((sum: number, expense: any) => sum + Number(expense.amount), 0);

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Planning</p>
          <h1>Budget Planner</h1>
          <p>Set monthly limits and compare them with actual spending.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile"><div className="metric-label">Budget This Month</div><div className="metric-value money">{formatPHPServer(totalBudget)}</div></div>
        <div className="metric-tile danger"><div className="metric-label">Actual Expenses</div><div className="metric-value money">{formatPHPServer(totalSpent)}</div></div>
        <div className={`metric-tile ${totalBudget - totalSpent < 0 ? "danger" : "emphasis"}`}><div className="metric-label">Remaining Budget</div><div className="metric-value money">{formatPHPServer(totalBudget - totalSpent)}</div><div className="metric-meta">Debt payments: {formatPHPServer(monthDebtPayments)} tracked separately</div></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header">Set Budget</div>
            <div className="card-body">
              <SimpleForm actionFn={createBudgetAction} submitLabel="Save Budget" fields={<>
                <div className="col-12"><label className="form-label required" htmlFor="month">Month</label><input className="form-control" id="month" name="month" type="date" defaultValue={month} required /><div className="form-text">Use the first day of the month.</div></div>
                <div className="col-12"><label className="form-label required" htmlFor="category">Category</label><input className="form-control" id="category" name="category" placeholder="e.g. Food, Transport, Utilities" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="amount">Budget Amount (PHP)</label><input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="notes">Notes</label><input className="form-control" id="notes" name="notes" /></div>
              </>} />
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header">Budget vs Actual · Current Month</div>
            <div className="card-body p-0">
              {currentBudgets.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No budgets for this month</div><p>Create category budgets to monitor spending.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th>Category</th><th className="amount">Budget</th><th className="amount">Actual</th><th className="amount">Remaining</th><th>Progress</th><th>Status</th><th className="amount">Action</th></tr></thead>
                    <tbody>
                      {currentBudgets.map((budget: any) => {
                        const actual = monthExpenses.filter((expense: any) => (expense.expense_categories?.name || "Uncategorized").toLowerCase() === budget.category.toLowerCase()).reduce((sum: number, expense: any) => sum + Number(expense.amount), 0);
                        const remaining = Number(budget.amount) - actual;
                        const percent = Number(budget.amount) > 0 ? Math.min(100, Math.round((actual / Number(budget.amount)) * 100)) : 0;
                        const fillClass = remaining < 0 ? "danger" : percent >= 80 ? "warning" : "";
                        return (
                          <tr key={budget.id}>
                            <td data-label="Category"><div className="table-title">{budget.category}</div></td>
                            <td data-label="Budget" className="amount money">{formatPHPServer(budget.amount)}</td>
                            <td data-label="Actual" className="amount money">{formatPHPServer(actual)}</td>
                            <td data-label="Remaining" className="amount money">{formatPHPServer(remaining)}</td>
                            <td data-label="Progress"><div className="progress-label"><span>{percent}% used</span><span>{formatPHPServer(remaining)}</span></div><div className="progress-track"><div className={`progress-fill ${fillClass}`} style={{ width: `${percent}%` }} /></div></td>
                            <td data-label="Status"><span className={`status-badge ${remaining < 0 ? "status-overdue" : "status-active"}`}>{remaining < 0 ? "Over budget" : "Within budget"}</span></td>
                            <td data-label="Action" className="actions-cell">
                              <div className="table-actions">
                                <form action={async (formData: FormData) => { "use server"; await deleteBudgetAction(formData); }}>
                                  <input type="hidden" name="id" value={budget.id} />
                                  <ConfirmSubmitButton message="Delete this budget? This cannot be undone.">Delete</ConfirmSubmitButton>
                                </form>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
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
