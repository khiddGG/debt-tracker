import Link from "next/link";
import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { daysBetween, formatDate, manilaDateString } from "@/lib/dates";

export default async function DebtsPage() {
  const { supabase, profile } = await requireOwner();
  const { data: debts } = await supabase
    .from("debts")
    .select("id,name,creditor_name,principal_original,current_balance,status,due_date,borrowed_date,debt_categories(name)")
    .eq("owner_id", profile.id)
    .order("created_at", { ascending: false });

  const today = manilaDateString();
  const activeDebts = (debts || []).filter((debt: any) => debt.status !== "archived");
  const totalOutstanding = activeDebts.reduce((sum: number, debt: any) => sum + Number(debt.current_balance), 0);
  const totalOriginal = activeDebts.reduce((sum: number, debt: any) => sum + Number(debt.principal_original), 0);
  const overdueCount = activeDebts.filter((debt: any) => debt.due_date && daysBetween(today, debt.due_date) < 0 && Number(debt.current_balance) > 0).length;
  const nextDue = activeDebts
    .filter((debt: any) => debt.due_date && Number(debt.current_balance) > 0)
    .map((debt: any) => debt.due_date as string)
    .sort()[0];

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Debt management</p>
          <h1>Debts</h1>
          <p>Track balances, deadlines, and obligations across every recorded debt.</p>
        </div>
        <div className="page-actions"><Link href="/debts/new" className="btn btn-primary">Add Debt</Link></div>
      </div>

      <div className="balance-hero">
        <div className="balance-primary">
          <div className="balance-label">Outstanding Balance</div>
          <div className="balance-value money">{formatPHPServer(totalOutstanding)}</div>
          <div className="balance-note">Across {activeDebts.length} active records</div>
        </div>
        <div className="balance-breakdown">
          <div className="balance-item"><div className="metric-label">Original Principal</div><div className="metric-value money">{formatPHPServer(totalOriginal)}</div><div className="metric-meta">Recorded borrowing amount</div></div>
          <div className="balance-item"><div className="metric-label">Next Deadline</div><div className="metric-value">{nextDue ? formatDate(nextDue) : "Not set"}</div><div className="metric-meta">Earliest debt due date</div></div>
          <div className="balance-item"><div className="metric-label">Overdue Debts</div><div className={`metric-value ${overdueCount > 0 ? "text-danger-custom" : ""}`}>{overdueCount}</div><div className="metric-meta">Past stated due date</div></div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">Debt Register</div>
        <div className="card-body p-0">
          {!debts || debts.length === 0 ? (
            <div className="empty-state"><div className="empty-state-title">No debts recorded</div><p>Add your first debt to start tracking balances, interest, and payment schedules.</p></div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-stack mb-0">
                <thead>
                  <tr>
                    <th scope="col">Debt</th>
                    <th scope="col">Creditor</th>
                    <th scope="col">Category</th>
                    <th scope="col" className="amount">Original Principal</th>
                    <th scope="col" className="amount">Current Balance</th>
                    <th scope="col">Due Date</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="amount">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {debts.map((debt: any) => (
                    <tr key={debt.id}>
                      <td data-label="Debt"><div className="table-title">{debt.name}</div><div className="table-sub">Borrowed {formatDate(debt.borrowed_date)}</div></td>
                      <td data-label="Creditor">{debt.creditor_name}</td>
                      <td data-label="Category">{debt.debt_categories?.[0]?.name || "Uncategorized"}</td>
                      <td data-label="Original Principal" className="amount money">{formatPHPServer(debt.principal_original)}</td>
                      <td data-label="Current Balance" className="amount money">{formatPHPServer(debt.current_balance)}</td>
                      <td data-label="Due Date">{debt.due_date ? formatDate(debt.due_date) : "Not set"}</td>
                      <td data-label="Status"><span className={`status-badge status-${debt.status}`}>{String(debt.status).replace("_", " ")}</span></td>
                      <td data-label="Action" className="actions-cell"><div className="table-actions"><Link href={`/debts/${debt.id}`} className="btn btn-outline-secondary btn-sm">View</Link></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
