import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth/session";
import { formatPHPServer } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { recomputeDebt } from "@/lib/data/debts";
import { getDebtBalanceBuckets } from "@/lib/data/payments";
import PaymentForm from "@/components/forms/PaymentForm";
import { ConfirmSubmitButton, PendingSubmitButton } from "@/components/forms/ConfirmSubmitButton";
import { addChargeAction, archiveDebtAction, updateScheduleAction } from "@/lib/data/debt-actions";
import { voidPaymentAction } from "@/lib/data/payment-actions";

export default async function DebtDetailPage({ params }: { params: { id: string } }) {
  const { supabase, profile } = await requireOwner();
  const id = params.id;

  await recomputeDebt(id, profile.id).catch(() => null);

  const [{ data: debt }, { data: rule }, { data: charges }, { data: interestEntries }, { data: payments }, { data: schedules }, { data: allDebts }] = await Promise.all([
    supabase.from("debts").select("id,name,creditor_name,principal_original,principal_remaining,current_balance,status,borrowed_date,due_date,next_due_date,interest_model,interest_rate_percent,upfront_interest_amount,notes,category_id,debt_categories(name)").eq("id", id).eq("owner_id", profile.id).single(),
    supabase.from("interest_rules").select("interest_type,fixed_amount,rate_percent,frequency,calculation_base,calculation_method,monthly_posting_day,start_date").eq("debt_id", id).eq("owner_id", profile.id).eq("is_active", true).maybeSingle(),
    supabase.from("debt_charges").select("id,charge_date,charge_type,amount,notes,is_void").eq("debt_id", id).eq("owner_id", profile.id).order("charge_date", { ascending: false }),
    supabase.from("interest_entries").select("id,period_start,period_end,billing_period,posted_date,previous_balance,rate_percent,new_balance,calculation_method,posting_type,amount,is_void").eq("debt_id", id).eq("owner_id", profile.id).order("period_end", { ascending: false }),
    supabase.from("payments").select("id,payment_date,amount,method,reference_number,voided_at,void_reason,payment_allocations(allocation_type,amount)").eq("debt_id", id).eq("owner_id", profile.id).order("payment_date", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("payment_schedules").select("id,next_due_date,amount_due,schedule_type,is_estimated").eq("debt_id", id).eq("owner_id", profile.id).eq("is_active", true).order("next_due_date", { ascending: true }),
    supabase.from("debts").select("id,name,creditor_name,current_balance").eq("owner_id", profile.id).neq("status", "archived").order("name"),
  ]);
  if (!debt) notFound();

  let buckets = { principalOutstanding: debt.principal_remaining, interestOutstanding: "0.00", chargesOutstanding: "0.00", totalOutstanding: debt.current_balance };
  try { buckets = await getDebtBalanceBuckets(id, profile.id); } catch {}

  const totalInterest = (interestEntries || []).filter((entry: any) => !entry.is_void).reduce((sum: number, entry: any) => sum + Number(entry.amount), 0);
  const totalCharges = (charges || []).filter((charge: any) => !charge.is_void).reduce((sum: number, charge: any) => sum + Number(charge.amount), 0);
  const totalPayments = (payments || []).filter((payment: any) => !payment.voided_at).reduce((sum: number, payment: any) => sum + Number(payment.amount), 0);
  const nextSchedule = (schedules || [])[0];

  async function archive() {
    "use server";
    await archiveDebtAction(id);
  }

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Debt Overview</p>
          <h1>{debt.name}</h1>
          <p>{debt.creditor_name} · {debt.debt_categories?.[0]?.name || "Uncategorized"}</p>
        </div>
        <div className="page-actions">
          <Link href={`/debts/${id}/edit`} className="btn btn-outline-secondary">Edit Debt</Link>
          <form action={archive}>
            <ConfirmSubmitButton className="btn btn-outline-danger" pendingLabel="Archiving..." message="Archive this debt? It will be hidden from active debt lists.">Archive</ConfirmSubmitButton>
          </form>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-tile emphasis"><div className="metric-label">Outstanding Balance</div><div className="metric-value money">{formatPHPServer(buckets.totalOutstanding)}</div></div>
        <div className="metric-tile"><div className="metric-label">Original Principal</div><div className="metric-value money">{formatPHPServer(debt.principal_original)}</div></div>
        <div className="metric-tile danger"><div className="metric-label">Interest Accumulated</div><div className="metric-value money">{formatPHPServer(totalInterest)}</div></div>
        <div className="metric-tile warning"><div className="metric-label">Additional Charges</div><div className="metric-value money">{formatPHPServer(totalCharges)}</div></div>
        <div className="metric-tile positive"><div className="metric-label">Total Payments</div><div className="metric-value money">{formatPHPServer(totalPayments)}</div></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card h-100">
            <div className="card-header">Debt Details</div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Status</span><span className="detail-value"><span className={`status-badge status-${debt.status}`}>{String(debt.status).replace("_", " ")}</span></span></div>
              <div className="detail-row"><span className="detail-label">Outstanding Principal</span><span className="detail-value money">{formatPHPServer(buckets.principalOutstanding)}</span></div>
              <div className="detail-row"><span className="detail-label">Outstanding Interest</span><span className="detail-value money">{formatPHPServer(buckets.interestOutstanding)}</span></div>
              <div className="detail-row"><span className="detail-label">Outstanding Charges</span><span className="detail-value money">{formatPHPServer(buckets.chargesOutstanding)}</span></div>
              <div className="detail-row"><span className="detail-label">Borrowed Date</span><span className="detail-value">{formatDate(debt.borrowed_date)}</span></div>
              <div className="detail-row"><span className="detail-label">Next Due Date</span><span className="detail-value">{(debt as any).next_due_date ? formatDate((debt as any).next_due_date) : (nextSchedule?.next_due_date ? formatDate(nextSchedule.next_due_date) : (debt.due_date ? formatDate(debt.due_date) : "Not set"))}{!(debt as any).next_due_date && nextSchedule?.is_estimated ? " (estimated)" : ""}</span></div>
              <div className="detail-row"><span className="detail-label">Due Date Source</span><span className="detail-value">{(debt as any).interest_model === "upfront_once" ? "System-generated monthly reminder" : (nextSchedule ? "Payment schedule" : "Debt due date")}</span></div>
              <div className="detail-row"><span className="detail-label">Scheduled Payment Amount</span><span className="detail-value money">{nextSchedule?.amount_due ? formatPHPServer(nextSchedule.amount_due) : "Not configured"}</span></div>
              <div className="detail-row"><span className="detail-label">Interest</span><span className="detail-value">{(debt as any).interest_model === "upfront_once" ? `${(debt as any).interest_rate_percent ? `${Number((debt as any).interest_rate_percent)}% one-time upfront` : "No interest"} (${formatPHPServer((debt as any).upfront_interest_amount || 0)})` : (rule ? `${rule.interest_type === "none" ? "No interest" : rule.interest_type === "fixed_amount" ? `Fixed ${formatPHPServer(rule.fixed_amount)} ${rule.frequency}` : `${Number(rule.rate_percent)}% ${rule.frequency}`} / ${String(rule.calculation_base).replace(/_/g, " ")} / ${rule.calculation_method}` : "No rule")}</span></div>
              <div className="detail-row"><span className="detail-label">Monthly Posting Day</span><span className="detail-value">{rule?.monthly_posting_day ? `Day ${rule.monthly_posting_day}` : "Not configured"}</span></div>
              <div className="detail-row"><span className="detail-label">Interest Start Date</span><span className="detail-value">{rule?.start_date ? formatDate(rule.start_date) : formatDate(debt.borrowed_date)}</span></div>
              <div className="detail-row"><span className="detail-label">Notes</span><span className="detail-value note-clamp">{debt.notes || "None"}</span></div>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="section-stack">
            {(debt as any).interest_model !== "upfront_once" ? (
            <div className="card">
              <div className="card-header">Payment Schedule</div>
              <div className="card-body">
                <div className="form-text mb-3">
                  {nextSchedule?.next_due_date ? (
                    <>Current next due date: <strong>{formatDate(nextSchedule.next_due_date)}</strong>{nextSchedule?.is_estimated ? " (estimated from default settings)" : ""}. </>
                  ) : "No schedule configured. "}
                  {nextSchedule?.is_estimated ? "Review or correct this if the creditor's actual deadline differs." : "You can set or correct the next due date here."}
                </div>
                <form action={async (formData: FormData) => { "use server"; await updateScheduleAction(formData); }} className="row g-3">
                  <input type="hidden" name="debt_id" value={id} />
                  <div className="col-md-6">
                    <label className="form-label required" htmlFor="next_due_date">Next Due Date</label>
                    <input className="form-control" id="next_due_date" name="next_due_date" type="date" defaultValue={nextSchedule?.next_due_date || ""} required />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="amount_due">Scheduled Amount (PHP)</label>
                    <input className="form-control" id="amount_due" name="amount_due" type="number" min="0" step="0.01" defaultValue={nextSchedule?.amount_due ?? ""} placeholder="Optional" />
                  </div>
                  <div className="col-12">
                    <label className="form-label" htmlFor="schedule_type">Schedule Type</label>
                    <select className="form-select" id="schedule_type" name="schedule_type" defaultValue={nextSchedule?.schedule_type || "monthly"}>
                      <option value="one_time">One-time</option>
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Biweekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div className="col-12 form-actions"><PendingSubmitButton pendingLabel="Saving...">Save Schedule</PendingSubmitButton></div>
                </form>
              </div>
            </div>
            ) : (
            <div className="card">
              <div className="card-header">Due Date Reminder</div>
              <div className="card-body">
                <p className="mb-2"><strong>Next automatically generated due date:</strong> {(debt as any).next_due_date ? formatDate((debt as any).next_due_date) : "No upcoming due date (debt fully paid or no outstanding balance)."}</p>
                <div className="form-text">This is a system-generated monthly tracking reminder based on the borrowing date. It is not a creditor-confirmed contractual deadline. It advances automatically after payments when a balance remains and clears when fully paid.</div>
              </div>
            </div>
            )}
            <div className="card">
              <div className="card-header">Add Charge</div>
              <div className="card-body">
                <form action={async (formData: FormData) => { "use server"; await addChargeAction(formData); }} className="row g-3">
                  <input type="hidden" name="debt_id" value={id} />
                  <div className="col-md-7">
                    <label className="form-label required" htmlFor="charge_type">Charge Type</label>
                    <select className="form-select" id="charge_type" name="charge_type" defaultValue="Processing Fee">
                      <option>Processing Fee</option><option>Service Fee</option><option>Late Payment Charge</option><option>Other Charge</option>
                    </select>
                  </div>
                  <div className="col-md-5">
                    <label className="form-label required" htmlFor="amount">Amount (PHP)</label>
                    <input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="charge_date">Date</label>
                    <input className="form-control" id="charge_date" name="charge_date" type="date" />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="cnotes">Notes</label>
                    <input className="form-control" id="cnotes" name="notes" />
                  </div>
                  <div className="col-12 form-actions"><PendingSubmitButton pendingLabel="Adding...">Add Charge</PendingSubmitButton></div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">Record Payment</div>
        <div className="card-body"><PaymentForm debts={(allDebts || []) as any} defaultDebtId={id} /></div>
      </div>

      <div className="card">
        <div className="card-header">Payment History</div>
        <div className="card-body p-0">
          {!payments || payments.length === 0 ? (
            <div className="empty-state"><div className="empty-state-title">No payments recorded</div><p>Payments will appear here after you record them.</p></div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-stack mb-0">
                <thead><tr><th>Date</th><th>Amount</th><th>Principal</th><th>Interest</th><th>Charges</th><th>Method</th><th>Reference</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {payments.map((payment: any) => {
                    const allocations = payment.payment_allocations || [];
                    const principal = allocations.filter((item: any) => item.allocation_type === "principal").reduce((sum: number, item: any) => sum + Number(item.amount), 0);
                    const interest = allocations.filter((item: any) => item.allocation_type === "interest").reduce((sum: number, item: any) => sum + Number(item.amount), 0);
                    const charge = allocations.filter((item: any) => item.allocation_type === "charge").reduce((sum: number, item: any) => sum + Number(item.amount), 0);
                    return (
                      <tr key={payment.id}>
                        <td data-label="Date">{formatDate(payment.payment_date)}</td>
                        <td data-label="Amount" className="amount money">{formatPHPServer(payment.amount)}</td>
                        <td data-label="Principal" className="money">{formatPHPServer(principal)}</td>
                        <td data-label="Interest" className="money">{formatPHPServer(interest)}</td>
                        <td data-label="Charges" className="money">{formatPHPServer(charge)}</td>
                        <td data-label="Method">{payment.method}</td>
                        <td data-label="Reference">{payment.reference_number || "-"}</td>
                        <td data-label="Status">{payment.voided_at ? <span className="status-badge status-voided">Voided</span> : <span className="status-badge status-recorded">Recorded</span>}</td>
                        <td data-label="Action" className="actions-cell">
                          {!payment.voided_at ? (
                            <form action={async (formData: FormData) => { "use server"; await voidPaymentAction(formData); }} className="table-actions">
                              <input type="hidden" name="payment_id" value={payment.id} />
                              <input type="hidden" name="reason" value="Voided by owner from debt detail page" />
                              <ConfirmSubmitButton pendingLabel="Voiding..." message="Void this payment? This reverses its allocation.">Void</ConfirmSubmitButton>
                            </form>
                          ) : <span className="table-sub">{payment.void_reason || "Voided"}</span>}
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

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Interest History</div>
            <div className="card-body p-0">
              {!interestEntries || interestEntries.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No interest entries</div><p>Interest accrual entries will appear here when applicable.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-stack mb-0">
                    <thead><tr><th>Billing Period</th><th>Posted</th><th>Previous Balance</th><th>Rate</th><th>Interest</th><th>New Balance</th><th>Status</th></tr></thead>
                    <tbody>
                      {interestEntries.map((entry: any) => (
                        <tr key={entry.id}>
                          <td data-label="Billing Period">{entry.billing_period ? formatDate(entry.billing_period) : "-"}</td>
                          <td data-label="Posted">{entry.posted_date ? formatDate(entry.posted_date) : formatDate(entry.period_end)}</td>
                          <td data-label="Previous Balance" className="money">{formatPHPServer(entry.previous_balance || 0)}</td>
                          <td data-label="Rate">{entry.rate_percent ? `${Number(entry.rate_percent)}%` : "-"}</td>
                          <td data-label="Interest" className="amount money">{formatPHPServer(entry.amount)}</td>
                          <td data-label="New Balance" className="money">{formatPHPServer(entry.new_balance || 0)}</td>
                          <td data-label="Status"><span className={`status-badge ${entry.is_void ? "status-voided" : "status-recorded"}`}>{entry.is_void ? "Voided" : "Posted"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Charges</div>
            <div className="card-body p-0">
              {!charges || charges.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No charges</div><p>Additional charges will appear here.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-stack mb-0">
                    <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Notes</th></tr></thead>
                    <tbody>
                      {charges.map((charge: any) => (
                        <tr key={charge.id}>
                          <td data-label="Date">{formatDate(charge.charge_date)}</td>
                          <td data-label="Type">{charge.charge_type}</td>
                          <td data-label="Amount" className="amount money">{formatPHPServer(charge.amount)}</td>
                          <td data-label="Notes">{charge.notes || "-"}</td>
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
