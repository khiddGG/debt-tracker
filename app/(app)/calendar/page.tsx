import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { daysBetween, formatDate, manilaDateString } from "@/lib/dates";

export default async function CalendarPage() {
  const { supabase, profile } = await requireOwner();
  const today = manilaDateString();
  const [{ data: schedules }, { data: debts }] = await Promise.all([
    supabase.from("payment_schedules").select("id,debt_id,next_due_date,amount_due,is_active,debts(id,name,creditor_name,current_balance,status,due_date,next_due_date)").eq("owner_id", profile.id).eq("is_active", true),
    supabase.from("debts").select("id,name,creditor_name,current_balance,status,due_date,next_due_date").eq("owner_id", profile.id).neq("status", "archived"),
  ]);

  const items = (schedules || [])
    .filter((schedule: any) => schedule.debts)
    .map((schedule: any) => {
      const days = daysBetween(today, schedule.next_due_date);
      const paid = schedule.debts.status === "fully_paid" || Number(schedule.debts.current_balance) <= 0;
      let status = "Upcoming";
      if (paid) status = "Paid";
      else if (days < 0) status = "Overdue";
      else if (days === 0) status = "Due today";
      return {
        id: schedule.id,
        creditor: schedule.debts.creditor_name,
        debt: schedule.debts.name,
        dueDate: schedule.next_due_date,
        amountDue: schedule.amount_due,
        balance: schedule.debts.current_balance,
        days,
        status,
      };
    });

  const scheduledDebtIds = new Set((schedules || []).map((schedule: any) => schedule.debt_id));
  for (const debt of (debts || [])) {
    const dueDate = (debt as any).next_due_date || debt.due_date;
    if (!dueDate || scheduledDebtIds.has(debt.id)) continue;
    const days = daysBetween(today, dueDate);
    const paid = debt.status === "fully_paid" || Number(debt.current_balance) <= 0;
    if (paid) continue;
    let status = "Upcoming";
    if (days < 0) status = "Overdue";
    else if (days === 0) status = "Due today";
    items.push({ id: debt.id, creditor: debt.creditor_name, debt: debt.name, dueDate, amountDue: null, balance: debt.current_balance, days, status });
  }
  items.sort((a: any, b: any) => a.dueDate.localeCompare(b.dueDate));

  const overdue = items.filter((item: any) => item.status === "Overdue");
  const dueToday = items.filter((item: any) => item.status === "Due today");
  const upcoming = items.filter((item: any) => item.status === "Upcoming");
  const paid = items.filter((item: any) => item.status === "Paid");

  const month = today.slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const itemsByDate = new Map<string, any[]>();
  for (const item of items) {
    const list = itemsByDate.get(item.dueDate) || [];
    list.push(item);
    itemsByDate.set(item.dueDate, list);
  }
  const nextMonthDate = new Date(`${month}-01T00:00:00Z`);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);
  const nextMonth = nextMonthDate.toISOString().slice(0, 7);
  const nextMonthItems = items.filter((item: any) => item.dueDate.startsWith(nextMonth));

  function statusClass(status: string) {
    if (status === "Overdue") return "status-overdue";
    if (status === "Due today") return "status-due_today";
    if (status === "Paid") return "status-fully_paid";
    return "status-upcoming";
  }

  function Table({ rows }: { rows: any[] }) {
    if (rows.length === 0) return <div className="empty-state"><div className="empty-state-title">No items</div><p>Nothing to show in this section.</p></div>;
    return (
      <div className="table-responsive">
        <table className="table table-hover table-stack mb-0">
          <thead><tr><th scope="col">Creditor</th><th scope="col">Debt</th><th scope="col" className="amount">Amount Due</th><th scope="col" className="amount">Remaining Balance</th><th scope="col">Due Date</th><th scope="col">Days</th><th scope="col">Status</th></tr></thead>
          <tbody>
            {rows.map((row: any) => (
              <tr key={row.id + row.dueDate}>
                <td data-label="Creditor"><div className="table-title">{row.creditor}</div></td>
                <td data-label="Debt">{row.debt}</td>
                <td data-label="Amount Due" className="amount money">{row.amountDue ? formatPHPServer(row.amountDue) : "Not configured"}</td>
                <td data-label="Remaining Balance" className="amount money">{formatPHPServer(row.balance)}</td>
                <td data-label="Due Date">{formatDate(row.dueDate)}</td>
                <td data-label="Days">{row.days}</td>
                <td data-label="Status"><span className={`status-badge ${statusClass(row.status)}`}>{row.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Schedule</p>
          <h1>Payment Calendar</h1>
          <p>Monitor system-generated monthly due dates, overdue items, and settled obligations.</p>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile danger"><div className="metric-label">Overdue</div><div className="metric-value">{overdue.length}</div></div>
        <div className="metric-tile warning"><div className="metric-label">Due Today</div><div className="metric-value">{dueToday.length}</div></div>
        <div className="metric-tile"><div className="metric-label">Upcoming</div><div className="metric-value">{upcoming.length}</div></div>
        <div className="metric-tile positive"><div className="metric-label">Next Month</div><div className="metric-value">{nextMonthItems.length}</div></div>
      </div>

      <div className="card">
        <div className="card-header">{formatDate(`${month}-01`, "MMMM yyyy")}</div>
        <div className="card-body p-0">
          <div className="calendar-weekdays">
            {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <div key={day}>{day}</div>)}
          </div>
          <div className="calendar-grid">
            {cells.map((date, index) => {
              const entries = date ? (itemsByDate.get(date) || []) : [];
              return (
                <div key={date || `empty-${index}`} className={`calendar-day ${date ? "" : "muted"} ${date === today ? "today" : ""}`}>
                  <div className="calendar-day-number">{date ? Number(date.slice(-2)) : ""}</div>
                  {date ? <div className="calendar-mobile-date">{formatDate(date, "MMM d")}</div> : null}
                  {entries.slice(0, 2).map((entry: any, entryIndex: number) => (
                    <div key={`${entry.id}-${entryIndex}`} className={`calendar-entry ${entry.status === "Overdue" ? "overdue" : entry.status === "Due today" ? "due_today" : entry.status === "Paid" ? "paid" : ""}`}>
                      {entry.creditor}
                    </div>
                  ))}
                  {entries.length > 2 ? <div className="text-note">+{entries.length - 2} more</div> : null}
                </div>
              );
            })}
          </div>
          <div className="calendar-legend">
            <span className="legend-item"><span className="legend-swatch overdue" />Overdue</span>
            <span className="legend-item"><span className="legend-swatch due_today" />Due today</span>
            <span className="legend-item"><span className="legend-swatch upcoming" />Upcoming</span>
            <span className="legend-item"><span className="legend-swatch paid" />Paid</span>
          </div>
        </div>
      </div>

      <div className="card"><div className="card-header">Overdue / Due Today</div><div className="card-body p-0"><Table rows={[...overdue, ...dueToday]} /></div></div>
      <div className="card"><div className="card-header">Upcoming Payments</div><div className="card-body p-0"><Table rows={upcoming} /></div></div>
      <div className="card"><div className="card-header">Next Month</div><div className="card-body p-0"><Table rows={nextMonthItems} /></div></div>
      <div className="card"><div className="card-header">Paid / Fully Settled</div><div className="card-body p-0"><Table rows={paid} /></div></div>
    </div>
  );
}
