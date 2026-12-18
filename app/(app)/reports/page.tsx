import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate, manilaDateString } from "@/lib/dates";
import { CashflowChartClient } from "@/components/charts/CashflowChartClient";

type SearchParams = { [key: string]: string | string[] | undefined };

function value(params: SearchParams, key: string): string {
  const raw = params[key];
  return Array.isArray(raw) ? (raw[0] || "") : (raw || "");
}

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, profile } = await requireOwner();
  const today = manilaDateString();
  const from = value(searchParams, "from") || today.slice(0, 7) + "-01";
  const to = value(searchParams, "to") || today;

  const [debtsRes, paymentsRes, interestRes, incomesRes, expensesRes, budgetsRes, savingsRes] = await Promise.all([
    supabase.from("debts").select("id,name,creditor_name,principal_original,current_balance,status,debt_categories(name)").eq("owner_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("payments").select("id,payment_date,amount,method,debt_id,debts(name,creditor_name),voided_at").eq("owner_id", profile.id).gte("payment_date", from).lte("payment_date", to).order("payment_date", { ascending: false }),
    supabase.from("interest_entries").select("id,period_end,amount,debt_id,debts(name,creditor_name),is_void").eq("owner_id", profile.id).gte("period_end", from).lte("period_end", to).order("period_end", { ascending: false }),
    supabase.from("incomes").select("id,received_date,source,category,amount").eq("owner_id", profile.id).gte("received_date", from).lte("received_date", to).order("received_date", { ascending: false }),
    supabase.from("expenses").select("id,expense_date,name,amount,expense_categories(name)").eq("owner_id", profile.id).gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false }),
    supabase.from("budgets").select("id,month,category,amount").eq("owner_id", profile.id).gte("month", from.slice(0, 7) + "-01").lte("month", to.slice(0, 7) + "-01").order("month", { ascending: false }),
    supabase.from("savings_goals").select("id,name,target_amount,current_amount").eq("owner_id", profile.id).order("created_at", { ascending: false }),
  ]);

  const debts = debtsRes.data || [];
  const payments = (paymentsRes.data || []).filter((payment: any) => !payment.voided_at);
  const interest = (interestRes.data || []).filter((entry: any) => !entry.is_void);
  const incomes = incomesRes.data || [];
  const expenses = expensesRes.data || [];
  const budgets = budgetsRes.data || [];
  const savings = savingsRes.data || [];

  const totalDebt = debts.filter((debt: any) => debt.status !== "archived").reduce((sum: number, debt: any) => sum + Number(debt.current_balance), 0);
  const totalPayments = payments.reduce((sum: number, payment: any) => sum + Number(payment.amount), 0);
  const totalInterest = interest.reduce((sum: number, entry: any) => sum + Number(entry.amount), 0);
  const totalIncome = incomes.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
  const totalExpenses = expenses.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
  const totalSavings = savings.reduce((sum: number, goal: any) => sum + Number(goal.current_amount), 0);

  const chartMap = new Map<string, { income: number; expenses: number; debtPayments: number }>();
  function bucket(date: string) {
    const key = date.slice(0, 7);
    if (!chartMap.has(key)) chartMap.set(key, { income: 0, expenses: 0, debtPayments: 0 });
    return chartMap.get(key)!;
  }
  for (const item of incomes) bucket(item.received_date).income += Number(item.amount);
  for (const item of expenses) bucket(item.expense_date).expenses += Number(item.amount);
  for (const item of payments) bucket(item.payment_date).debtPayments += Number(item.amount);
  const chartData = Array.from(chartMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([monthKey, values]) => ({
    month: formatDate(`${monthKey}-01`, "MMM yyyy"),
    income: values.income,
    expenses: values.expenses,
    debtPayments: values.debtPayments,
  }));

  const exportHref = (type: string) => `/api/export?type=${encodeURIComponent(type)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Analysis</p>
          <h1>Reports</h1>
          <p>Financial reports based on actual recorded data.</p>
          <p className="text-note mt-1">Selected period: {formatDate(from)} to {formatDate(to)}</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <form method="get" className="filter-grid">
            <div><label className="form-label" htmlFor="from">From</label><input className="form-control" id="from" name="from" type="date" defaultValue={from} /></div>
            <div><label className="form-label" htmlFor="to">To</label><input className="form-control" id="to" name="to" type="date" defaultValue={to} /></div>
            <div className="form-actions"><button className="btn btn-primary" type="submit">Apply Filter</button></div>
          </form>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile danger"><div className="metric-label">Outstanding Debt</div><div className="metric-value money">{formatPHPServer(totalDebt)}</div></div>
        <div className="metric-tile positive"><div className="metric-label">Payments in Period</div><div className="metric-value money">{formatPHPServer(totalPayments)}</div></div>
        <div className="metric-tile"><div className="metric-label">Interest in Period</div><div className="metric-value money">{formatPHPServer(totalInterest)}</div></div>
        <div className="metric-tile positive"><div className="metric-label">Income in Period</div><div className="metric-value money">{formatPHPServer(totalIncome)}</div></div>
        <div className="metric-tile danger"><div className="metric-label">Expenses in Period</div><div className="metric-value money">{formatPHPServer(totalExpenses)}</div></div>
        <div className="metric-tile emphasis"><div className="metric-label">Savings Current</div><div className="metric-value money">{formatPHPServer(totalSavings)}</div></div>
      </div>

      <div className="card">
        <div className="card-header">Income and Expense Trend</div>
        <div className="card-body"><CashflowChartClient data={chartData} /></div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center gap-2 flex-wrap"><span>Debt Summary</span><a className="btn btn-outline-secondary btn-sm" href={exportHref("debts")}>Export CSV</a></div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-stack mb-0">
              <thead><tr><th scope="col">Debt</th><th scope="col">Creditor</th><th scope="col">Category</th><th scope="col" className="amount">Original</th><th scope="col" className="amount">Balance</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {debts.length === 0 ? <tr><td colSpan={6}><div className="table-empty">No debt records.</div></td></tr> : debts.map((debt: any) => (
                  <tr key={debt.id}>
                    <td data-label="Debt"><div className="table-title">{debt.name}</div></td>
                    <td data-label="Creditor">{debt.creditor_name}</td>
                    <td data-label="Category">{debt.debt_categories?.[0]?.name || "Uncategorized"}</td>
                    <td data-label="Original" className="amount money">{formatPHPServer(debt.principal_original)}</td>
                    <td data-label="Balance" className="amount money">{formatPHPServer(debt.current_balance)}</td>
                    <td data-label="Status"><span className={`status-badge status-${debt.status}`}>{String(debt.status).replace("_", " ")}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center gap-2 flex-wrap"><span>Payment History</span><a className="btn btn-outline-secondary btn-sm" href={exportHref("payments")}>Export CSV</a></div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-stack mb-0">
              <thead><tr><th scope="col">Date</th><th scope="col">Debt</th><th scope="col">Creditor</th><th scope="col" className="amount">Amount</th><th scope="col">Method</th></tr></thead>
              <tbody>
                {payments.length === 0 ? <tr><td colSpan={5}><div className="table-empty">No payments in the selected period.</div></td></tr> : payments.map((payment: any) => (
                  <tr key={payment.id}>
                    <td data-label="Date">{formatDate(payment.payment_date)}</td>
                    <td data-label="Debt">{payment.debts?.name || "-"}</td>
                    <td data-label="Creditor">{payment.debts?.creditor_name || "-"}</td>
                    <td data-label="Amount" className="amount money">{formatPHPServer(payment.amount)}</td>
                    <td data-label="Method">{payment.method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center gap-2 flex-wrap"><span>Interest Summary</span><a className="btn btn-outline-secondary btn-sm" href={exportHref("interest")}>Export CSV</a></div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-stack mb-0">
              <thead><tr><th scope="col">Period End</th><th scope="col">Debt</th><th scope="col">Creditor</th><th scope="col" className="amount">Amount</th></tr></thead>
              <tbody>
                {interest.length === 0 ? <tr><td colSpan={4}><div className="table-empty">No interest entries in the selected period.</div></td></tr> : interest.map((entry: any) => (
                  <tr key={entry.id}>
                    <td data-label="Period End">{formatDate(entry.period_end)}</td>
                    <td data-label="Debt">{entry.debts?.name || "-"}</td>
                    <td data-label="Creditor">{entry.debts?.creditor_name || "-"}</td>
                    <td data-label="Amount" className="amount money">{formatPHPServer(entry.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header d-flex justify-content-between align-items-center gap-2 flex-wrap"><span>Income Report</span><a className="btn btn-outline-secondary btn-sm" href={exportHref("income")}>Export CSV</a></div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover table-stack mb-0">
                  <thead><tr><th scope="col">Date</th><th scope="col">Source</th><th scope="col">Category</th><th scope="col" className="amount">Amount</th></tr></thead>
                  <tbody>
                    {incomes.length === 0 ? <tr><td colSpan={4}><div className="table-empty">No income in the selected period.</div></td></tr> : incomes.map((item: any) => (
                      <tr key={item.id}><td data-label="Date">{formatDate(item.received_date)}</td><td data-label="Source">{item.source}</td><td data-label="Category">{item.category}</td><td data-label="Amount" className="amount money">{formatPHPServer(item.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header d-flex justify-content-between align-items-center gap-2 flex-wrap"><span>Expense Report</span><a className="btn btn-outline-secondary btn-sm" href={exportHref("expenses")}>Export CSV</a></div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover table-stack mb-0">
                  <thead><tr><th scope="col">Date</th><th scope="col">Name</th><th scope="col">Category</th><th scope="col" className="amount">Amount</th></tr></thead>
                  <tbody>
                    {expenses.length === 0 ? <tr><td colSpan={4}><div className="table-empty">No expenses in the selected period.</div></td></tr> : expenses.map((item: any) => (
                      <tr key={item.id}><td data-label="Date">{formatDate(item.expense_date)}</td><td data-label="Name">{item.name}</td><td data-label="Category">{item.expense_categories?.name || "Uncategorized"}</td><td data-label="Amount" className="amount money">{formatPHPServer(item.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Budget Performance</div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover table-stack mb-0">
                  <thead><tr><th scope="col">Month</th><th scope="col">Category</th><th scope="col" className="amount">Budget</th></tr></thead>
                  <tbody>
                    {budgets.length === 0 ? <tr><td colSpan={3}><div className="table-empty">No budgets configured.</div></td></tr> : budgets.map((budget: any) => (
                      <tr key={budget.id}><td data-label="Month">{formatDate(budget.month, "MMM yyyy")}</td><td data-label="Category">{budget.category}</td><td data-label="Budget" className="amount money">{formatPHPServer(budget.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Savings Progress</div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover table-stack mb-0">
                  <thead><tr><th scope="col">Goal</th><th scope="col" className="amount">Target</th><th scope="col" className="amount">Current</th><th scope="col" className="amount">Remaining</th></tr></thead>
                  <tbody>
                    {savings.length === 0 ? <tr><td colSpan={4}><div className="table-empty">No savings goals.</div></td></tr> : savings.map((goal: any) => {
                      const remaining = Math.max(0, Number(goal.target_amount) - Number(goal.current_amount));
                      return <tr key={goal.id}><td data-label="Goal">{goal.name}</td><td data-label="Target" className="amount money">{formatPHPServer(goal.target_amount)}</td><td data-label="Current" className="amount money">{formatPHPServer(goal.current_amount)}</td><td data-label="Remaining" className="amount money">{formatPHPServer(remaining)}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
