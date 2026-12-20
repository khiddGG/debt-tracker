import Link from "next/link";
import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { daysBetween, formatDate, manilaDateString } from "@/lib/dates";
import { CashflowChartClient } from "@/components/charts/CashflowChartClient";

function statusClass(status: string) {
  if (status === "Overdue") return "status-overdue";
  if (status === "Due today") return "status-due_today";
  return "status-upcoming";
}

function daysLabel(days: number) {
  if (days < 0) return `${Math.abs(days)} overdue`;
  if (days === 0) return "Today";
  return `${days} days`;
}

export default async function DashboardPage() {
  const { supabase, profile } = await requireOwner();
  const today = manilaDateString();
  const [{ data, error }, { data: debtRows }, { data: schedules }] = await Promise.all([
    supabase.rpc("get_dashboard_summary", { p_owner_id: profile.id, p_today: today }),
    supabase.from("debts").select("id,name,creditor_name,current_balance,status,due_date,next_due_date").eq("owner_id", profile.id).neq("status", "archived"),
    supabase.from("payment_schedules").select("debt_id,next_due_date,amount_due").eq("owner_id", profile.id).eq("is_active", true),
  ]);

  const summary = (data || {}) as any;
  const totals = { ...(summary.totals || {}) } as any;
  const scheduledDebtIds = new Set((schedules || []).map((schedule: any) => schedule.debt_id));
  const generatedUpcoming = (debtRows || [])
    .filter((debt: any) => !scheduledDebtIds.has(debt.id))
    .filter((debt: any) => {
      const dueDate = (debt as any).next_due_date || debt.due_date;
      return debt.status !== "fully_paid" && Number(debt.current_balance) > 0 && !!dueDate;
    })
    .map((debt: any) => {
      const dueDate = (debt as any).next_due_date || debt.due_date;
      const daysRemaining = daysBetween(today, dueDate);
      return {
        id: debt.id,
        creditor: debt.creditor_name,
        debt: debt.name,
        amountDue: null,
        balance: debt.current_balance,
        dueDate,
        daysRemaining,
        status: daysRemaining < 0 ? "Overdue" : daysRemaining === 0 ? "Due today" : "Upcoming",
      };
    });
  const obligations = [...(summary.upcoming || []), ...generatedUpcoming.filter((item: any) => item.daysRemaining >= 0)];
  const upcoming = obligations.sort((a: any, b: any) => a.dueDate.localeCompare(b.dueDate)).slice(0, 10);
  const allGenerated = [
    ...(debtRows || []).filter((debt: any) => {
      const dueDate = (debt as any).next_due_date || debt.due_date;
      return debt.status !== "fully_paid" && Number(debt.current_balance) > 0 && !!dueDate;
    }).map((debt: any) => {
      const dueDate = (debt as any).next_due_date || debt.due_date;
      return { dueDate, daysRemaining: daysBetween(today, dueDate) };
    }),
  ];
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = new Date(`${monthStart}T00:00:00Z`);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
  monthEnd.setUTCDate(0);
  const monthEndStr = monthEnd.toISOString().slice(0, 10);
  totals.dueThisMonthCount = allGenerated.filter((item: any) => item.dueDate >= monthStart && item.dueDate <= monthEndStr).length;
  totals.upcomingCount = allGenerated.filter((item: any) => item.daysRemaining >= 0).length;
  totals.overdueCount = allGenerated.filter((item: any) => item.daysRemaining < 0).length;
  const recentPayments = summary.recentPayments || [];
  const debts = summary.debts || [];
  const cashflow = summary.cashflow || [];
  const remaining = Number(totals.monthIncome || 0) - Number(totals.monthExpenses || 0) - Number(totals.monthDebtPayments || 0);

  return (
    <div className="section-stack">
      {error ? <div className="alert alert-danger" role="alert">Financial summary could not be loaded. Please refresh the page.</div> : null}

      <div>
        <div className="page-header">
          <div>
            <p className="page-kicker">Overview</p>
            <h1>Financial Overview</h1>
              <p>Your balances, obligations, and cash flow as of {formatDate(today)}. Due dates are system-generated monthly reminders unless confirmed otherwise.</p>
          </div>
          <div className="page-actions">
            <Link className="btn btn-primary" href="/transactions">Record Payment</Link>
            <Link className="btn btn-outline-secondary" href="/debts/new">Add Debt</Link>
          </div>
        </div>

        <div className="balance-hero">
          <div className="balance-primary">
            <div className="balance-label">Total Outstanding Debt</div>
            <div className="balance-value money">{formatPHPServer(totals.totalOutstanding)}</div>
            <div className="balance-note">Current balance across all active debts</div>
          </div>
          <div className="balance-breakdown">
            <div className="balance-item">
              <div className="metric-label">Total Original Borrowed</div>
              <div className="metric-value money">{formatPHPServer(totals.totalOriginal)}</div>
              <div className="metric-meta">Principal recorded at origin</div>
            </div>
            <div className="balance-item">
              <div className="metric-label">Total Payments Made</div>
              <div className="metric-value money">{formatPHPServer(totals.totalPayments)}</div>
              <div className="metric-meta">Non-voided payments</div>
            </div>
            <div className="balance-item">
              <div className="metric-label">Total Interest Accumulated</div>
              <div className="metric-value money">{formatPHPServer(totals.totalInterest)}</div>
              <div className="metric-meta">Posted interest ledger</div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="section-heading"><div><h2>Obligations</h2><p>What needs attention now</p></div></div>
        <div className="metric-grid">
          <div className="metric-tile"><div className="metric-label">Additional Charges</div><div className="metric-value money">{formatPHPServer(totals.totalCharges)}</div><div className="metric-meta">Fees and other charges</div></div>
          <div className="metric-tile"><div className="metric-label">Payments Due This Month</div><div className="metric-value">{totals.dueThisMonthCount || 0}</div><div className="metric-meta">Scheduled this month</div></div>
          <div className="metric-tile"><div className="metric-label">Upcoming Payments</div><div className="metric-value">{totals.upcomingCount || 0}</div><div className="metric-meta">Scheduled from today onward</div></div>
          <div className={`metric-tile ${Number(totals.overdueCount || 0) > 0 ? "danger" : ""}`}><div className="metric-label">Overdue Payments</div><div className="metric-value">{totals.overdueCount || 0}</div><div className="metric-meta">{Number(totals.overdueCount || 0) > 0 ? "Needs attention" : "No overdue items"}</div></div>
        </div>
      </div>

      <div>
        <div className="section-heading"><div><h2>Cash Flow</h2><p>Current month and overall savings</p></div></div>
        <div className="metric-grid">
          <div className="metric-tile positive"><div className="metric-label">Monthly Income</div><div className="metric-value money">{formatPHPServer(totals.monthIncome)}</div><div className="metric-meta">Current month to date</div></div>
          <div className="metric-tile"><div className="metric-label">Monthly Expenses</div><div className="metric-value money">{formatPHPServer(totals.monthExpenses)}</div><div className="metric-meta">Current month to date</div></div>
          <div className={`metric-tile ${remaining < 0 ? "danger" : "emphasis"}`}><div className="metric-label">Remaining Monthly Budget</div><div className="metric-value money">{formatPHPServer(remaining)}</div><div className="metric-meta">Income less expenses and debt payments</div></div>
          <div className="metric-tile"><div className="metric-label">Total Savings</div><div className="metric-value money">{formatPHPServer(totals.totalSavings)}</div><div className="metric-meta">Across savings goals</div></div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">Upcoming Payments</div>
        <div className="card-body p-0">
          {upcoming.length === 0 ? (
              <div className="empty-state"><div className="empty-state-title">No upcoming payments</div><p>Upcoming monthly due dates appear here automatically while debts remain outstanding.</p></div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-stack mb-0">
                <thead><tr><th scope="col">Creditor</th><th scope="col">Debt Name</th><th scope="col" className="amount">Amount Due</th><th scope="col">Due Date</th><th scope="col">Days Remaining</th><th scope="col">Payment Status</th></tr></thead>
                <tbody>
                  {upcoming.map((item: any) => (
                    <tr key={item.id}>
                      <td data-label="Creditor"><div className="table-title">{item.creditor}</div></td>
                      <td data-label="Debt Name"><div className="table-title">{item.debt}</div><div className="table-sub">Balance {formatPHPServer(item.balance)}</div></td>
                      <td data-label="Amount Due" className="amount money">{item.amountDue == null ? "Not configured" : formatPHPServer(item.amountDue)}</td>
                      <td data-label="Due Date">{formatDate(item.dueDate)}</td>
                      <td data-label="Days Remaining">{daysLabel(Number(item.daysRemaining))}</td>
                      <td data-label="Payment Status"><span className={`status-badge ${statusClass(item.status)}`}>{item.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header">Monthly Financial Summary</div>
            <div className="card-body">
              <CashflowChartClient data={cashflow} />
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header">Period Breakdown</div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Income this month</span><span className="detail-value money">{formatPHPServer(totals.monthIncome)}</span></div>
              <div className="detail-row"><span className="detail-label">Expenses this month</span><span className="detail-value money">{formatPHPServer(totals.monthExpenses)}</span></div>
              <div className="detail-row"><span className="detail-label">Debt payments this month</span><span className="detail-value money">{formatPHPServer(totals.monthDebtPayments)}</span></div>
              <div className="detail-row"><span className="detail-label">Net position</span><span className="detail-value money">{formatPHPServer(remaining)}</span></div>
              <div className="detail-row"><span className="detail-label">Total savings</span><span className="detail-value money">{formatPHPServer(totals.totalSavings)}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header">Recent Transactions</div>
            <div className="card-body p-0">
              {recentPayments.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No transactions yet</div><p>Recorded payments will appear here.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Category</th><th scope="col" className="amount">Amount</th><th scope="col">Transaction Type</th></tr></thead>
                    <tbody>
                      {recentPayments.map((item: any) => (
                        <tr key={item.id}>
                          <td data-label="Date">{formatDate(item.date)}</td>
                          <td data-label="Description"><div className="table-title">{item.description}</div><div className="table-sub">{item.method}</div></td>
                          <td data-label="Category">{item.category}</td>
                          <td data-label="Amount" className="amount money">{formatPHPServer(item.amount)}</td>
                          <td data-label="Transaction Type"><span className={`status-badge ${item.type === "Payment" ? "status-active" : "status-overdue"}`}>{item.type}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card h-100">
            <div className="card-header">Debt Position</div>
            <div className="card-body p-0">
              {debts.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No debts yet</div><p>Add a debt to see it here.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-stack mb-0">
                    <thead><tr><th scope="col">Debt</th><th scope="col" className="amount">Balance</th><th scope="col">Status</th></tr></thead>
                    <tbody>
                      {debts.map((item: any) => (
                        <tr key={item.id}>
                          <td data-label="Debt"><div className="table-title">{item.creditor}</div><div className="table-sub">{item.name}</div></td>
                          <td data-label="Balance" className="amount money">{formatPHPServer(item.balance)}</td>
                          <td data-label="Status"><span className={`status-badge status-${item.status}`}>{String(item.status).replace("_", " ")}</span></td>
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
