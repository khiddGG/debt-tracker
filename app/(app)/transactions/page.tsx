import Link from "next/link";
import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import PaymentForm from "@/components/forms/PaymentForm";

const PAGE_SIZE = 25;

type SearchParams = { [key: string]: string | string[] | undefined };

function value(params: SearchParams, key: string): string {
  const raw = params[key];
  return Array.isArray(raw) ? (raw[0] || "") : (raw || "");
}

export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, profile } = await requireOwner();
  const from = value(searchParams, "from");
  const to = value(searchParams, "to");
  const debtId = value(searchParams, "debt");
  const method = value(searchParams, "method");
  const status = value(searchParams, "status");
  const search = value(searchParams, "q").replace(/[(),]/g, " ").trim();
  const requestedPage = Number(value(searchParams, "page") || "1");
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.floor(requestedPage) : 1;

  let query = supabase
    .from("payments")
    .select("id,amount,payment_date,method,reference_number,notes,allocation_mode,voided_at,debt_id,debts(name,creditor_name),payment_allocations(allocation_type,amount)", { count: "exact" })
    .eq("owner_id", profile.id);

  if (from) query = query.gte("payment_date", from);
  if (to) query = query.lte("payment_date", to);
  if (debtId) query = query.eq("debt_id", debtId);
  if (method) query = query.eq("method", method);
  if (status === "recorded") query = query.is("voided_at", null);
  if (status === "voided") query = query.not("voided_at", "is", null);
  if (search) query = query.or(`reference_number.ilike.%${search}%,notes.ilike.%${search}%`);

  const [{ data: payments, count }, { data: debts }] = await Promise.all([
    query
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("debts").select("id,name,creditor_name,current_balance").eq("owner_id", profile.id).neq("status", "archived").order("name"),
  ]);

  const totalCount = count || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  function hrefFor(targetPage: number) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (debtId) params.set("debt", debtId);
    if (method) params.set("method", method);
    if (status) params.set("status", status);
    if (search) params.set("q", search);
    params.set("page", String(targetPage));
    return `/transactions?${params.toString()}`;
  }

  const activeFilters = [
    from ? `From ${formatDate(from)}` : "",
    to ? `To ${formatDate(to)}` : "",
    debtId ? `Debt ${(debts || []).find((debt: any) => debt.id === debtId)?.name || "selected"}` : "",
    method ? `Method ${method}` : "",
    status ? `Status ${status}` : "",
    search ? `Search "${search}"` : "",
  ].filter(Boolean);

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Payments</p>
          <h1>Transactions</h1>
          <p>Record payments and review the complete payment history.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-header">Record Payment</div>
        <div className="card-body"><PaymentForm debts={(debts || []) as any} /></div>
      </div>

      <div className="card">
        <div className="card-header">Payment History</div>
        <div className="card-body">
          <form method="get" className="filter-grid">
            <div>
              <label className="form-label" htmlFor="q">Search</label>
              <input className="form-control" id="q" name="q" defaultValue={search} placeholder="Reference or notes" />
            </div>
            <div>
              <label className="form-label" htmlFor="from">From</label>
              <input className="form-control" id="from" name="from" type="date" defaultValue={from} />
            </div>
            <div>
              <label className="form-label" htmlFor="to">To</label>
              <input className="form-control" id="to" name="to" type="date" defaultValue={to} />
            </div>
            <div>
              <label className="form-label" htmlFor="debt">Debt</label>
              <select className="form-select" id="debt" name="debt" defaultValue={debtId}>
                <option value="">All debts</option>
                {(debts || []).map((debt: any) => <option key={debt.id} value={debt.id}>{debt.name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="method">Payment Method</label>
              <select className="form-select" id="method" name="method" defaultValue={method}>
                <option value="">All methods</option>
                <option>Cash</option><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Other</option>
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="status">Status</label>
              <select className="form-select" id="status" name="status" defaultValue={status}>
                <option value="">All statuses</option>
                <option value="recorded">Recorded</option>
                <option value="voided">Voided</option>
              </select>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">Apply Filters</button>
              <Link className="btn btn-outline-secondary" href="/transactions">Reset</Link>
            </div>
          </form>
          <div className="text-note mt-3">{activeFilters.length > 0 ? `Active filters: ${activeFilters.join(" | ")}` : "Showing all recorded payments."}</div>
        </div>
        <div className="card-body p-0">
          {!payments || payments.length === 0 ? (
            <div className="empty-state"><div className="empty-state-title">No payments found</div><p>Adjust the filters or record a new payment.</p></div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-stack mb-0">
                <thead><tr><th scope="col">Date</th><th scope="col">Debt</th><th scope="col">Creditor</th><th scope="col" className="amount">Amount</th><th scope="col" className="amount">Principal</th><th scope="col" className="amount">Interest</th><th scope="col" className="amount">Charges</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {payments.map((payment: any) => {
                    const allocations = payment.payment_allocations || [];
                    const sum = (type: string) => allocations.filter((item: any) => item.allocation_type === type).reduce((total: number, item: any) => total + Number(item.amount), 0);
                    return (
                      <tr key={payment.id}>
                        <td data-label="Date">{formatDate(payment.payment_date)}</td>
                        <td data-label="Debt"><div className="table-title">{payment.debts?.name || "Debt"}</div></td>
                        <td data-label="Creditor">{payment.debts?.creditor_name || "-"}</td>
                        <td data-label="Amount" className="amount money">{formatPHPServer(payment.amount)}</td>
                        <td data-label="Principal" className="amount money">{formatPHPServer(sum("principal"))}</td>
                        <td data-label="Interest" className="amount money">{formatPHPServer(sum("interest"))}</td>
                        <td data-label="Charges" className="amount money">{formatPHPServer(sum("charge"))}</td>
                        <td data-label="Method">{payment.method}</td>
                        <td data-label="Reference">{payment.reference_number || "-"}</td>
                        <td data-label="Status"><span className={`status-badge ${payment.voided_at ? "status-overdue" : "status-active"}`}>{payment.voided_at ? "Voided" : "Recorded"}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="pagination">
            <span>Showing {payments?.length || 0} of {totalCount} records</span>
            <div className="pagination-controls">
              {currentPage > 1 ? <Link className="btn btn-outline-secondary btn-sm" href={hrefFor(currentPage - 1)}>Previous</Link> : <button type="button" className="btn btn-outline-secondary btn-sm" disabled aria-disabled="true">Previous</button>}
              <span>Page {currentPage} of {totalPages}</span>
              {currentPage < totalPages ? <Link className="btn btn-outline-secondary btn-sm" href={hrefFor(currentPage + 1)}>Next</Link> : <button type="button" className="btn btn-outline-secondary btn-sm" disabled aria-disabled="true">Next</button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
