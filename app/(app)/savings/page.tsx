import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { createSavingsGoalAction, addSavingsTxAction } from "@/lib/data/finance-actions";
import { SimpleForm } from "@/components/forms/SimpleForm";

export default async function SavingsPage() {
  const { supabase, profile } = await requireOwner();
  const [{ data: goals }, { data: transactions }] = await Promise.all([
    supabase.from("savings_goals").select("*").eq("owner_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("savings_transactions").select("*, savings_goals(name)").eq("owner_id", profile.id).order("transaction_date", { ascending: false }).limit(20),
  ]);
  const total = (goals || []).reduce((sum: number, goal: any) => sum + Number(goal.current_amount), 0);
  const targetTotal = (goals || []).reduce((sum: number, goal: any) => sum + Number(goal.target_amount), 0);
  const overallPercent = targetTotal > 0 ? Math.min(100, Math.round((total / targetTotal) * 100)) : 0;

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Savings</p>
          <h1>Savings</h1>
          <p>Create goals and track contributions toward each target.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile positive"><div className="metric-label">Total Saved</div><div className="metric-value money">{formatPHPServer(total)}</div></div>
        <div className="metric-tile"><div className="metric-label">Goals</div><div className="metric-value">{(goals || []).length}</div></div>
        <div className="metric-tile emphasis"><div className="metric-label">Combined Target</div><div className="metric-value money">{formatPHPServer(targetTotal)}</div><div className="progress-label"><span>{overallPercent}% complete</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${overallPercent}%` }} /></div></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header">New Savings Goal</div>
            <div className="card-body">
              <SimpleForm actionFn={createSavingsGoalAction} submitLabel="Create Goal" fields={<>
                <div className="col-12"><label className="form-label required" htmlFor="name">Goal Name</label><input className="form-control" id="name" name="name" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="target_amount">Target Amount (PHP)</label><input className="form-control" id="target_amount" name="target_amount" type="number" min="0.01" step="0.01" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="target_date">Target Date</label><input className="form-control" id="target_date" name="target_date" type="date" /></div>
                <div className="col-12"><label className="form-label" htmlFor="notes">Notes</label><textarea className="form-control" id="notes" name="notes" rows={2} /></div>
              </>} />
            </div>
          </div>

          <div className="card">
            <div className="card-header">Add Savings Transaction</div>
            <div className="card-body">
              <SimpleForm actionFn={addSavingsTxAction} submitLabel="Record Transaction" fields={<>
                <div className="col-12"><label className="form-label required" htmlFor="goal_id">Goal</label><select className="form-select" id="goal_id" name="goal_id" required defaultValue=""><option value="">Select goal</option>{(goals || []).map((goal: any) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select></div>
                <div className="col-12"><label className="form-label required" htmlFor="transaction_type">Type</label><select className="form-select" id="transaction_type" name="transaction_type" defaultValue="deposit"><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option></select></div>
                <div className="col-12"><label className="form-label required" htmlFor="amount">Amount (PHP)</label><input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required /></div>
                <div className="col-12"><label className="form-label required" htmlFor="transaction_date">Date</label><input className="form-control" id="transaction_date" name="transaction_date" type="date" required /></div>
                <div className="col-12"><label className="form-label" htmlFor="tnotes">Notes</label><input className="form-control" id="tnotes" name="notes" /></div>
              </>} />
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card mb-3">
            <div className="card-header">Goals</div>
            <div className="card-body p-0">
              {!goals || goals.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No savings goals</div><p>Create a goal to start tracking savings progress.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th>Goal</th><th className="amount">Target</th><th className="amount">Current</th><th className="amount">Remaining</th><th>Target Date</th><th>Progress</th></tr></thead>
                    <tbody>
                      {goals.map((goal: any) => {
                        const remaining = Math.max(0, Number(goal.target_amount) - Number(goal.current_amount));
                        const percent = Number(goal.target_amount) > 0 ? Math.min(100, Math.round((Number(goal.current_amount) / Number(goal.target_amount)) * 100)) : 0;
                        return (
                          <tr key={goal.id}>
                            <td data-label="Goal"><div className="table-title">{goal.name}</div></td>
                            <td data-label="Target" className="amount money">{formatPHPServer(goal.target_amount)}</td>
                            <td data-label="Current" className="amount money">{formatPHPServer(goal.current_amount)}</td>
                            <td data-label="Remaining" className="amount money">{formatPHPServer(remaining)}</td>
                            <td data-label="Target Date">{goal.target_date ? formatDate(goal.target_date) : "Not set"}</td>
                            <td data-label="Progress"><div className="progress-label"><span>{percent}%</span><span>{formatPHPServer(goal.current_amount)}</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${percent}%` }} /></div></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">Recent Savings Transactions</div>
            <div className="card-body p-0">
              {!transactions || transactions.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No savings transactions</div><p>Deposits and withdrawals will appear here.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-stack mb-0">
                    <thead><tr><th>Date</th><th>Goal</th><th>Type</th><th className="amount">Amount</th></tr></thead>
                    <tbody>
                      {transactions.map((transaction: any) => (
                        <tr key={transaction.id}>
                          <td data-label="Date">{formatDate(transaction.transaction_date)}</td>
                          <td data-label="Goal">{transaction.savings_goals?.name || "Goal"}</td>
                          <td data-label="Type"><span className={`status-badge ${transaction.transaction_type === "deposit" ? "status-active" : "status-upcoming"}`}>{transaction.transaction_type}</span></td>
                          <td data-label="Amount" className="amount money">{formatPHPServer(transaction.amount)}</td>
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
