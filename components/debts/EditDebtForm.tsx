"use client";
import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { updateDebtAction } from "@/lib/data/debt-actions";
import type { ActionResult } from "@/types";
import { FieldError } from "@/components/forms/FieldError";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving..." : "Update Debt"}</button>;
}

export default function EditDebtForm({ debt, rule, schedule, categories }: { debt: any; rule: any; schedule: any; categories: { id: string; name: string }[] }) {
  const bound = updateDebtAction.bind(null, debt.id);
  const [state, action] = useFormState<ActionResult | null, FormData>(bound, null);
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Updated."}</div> : null}
      <div className="row g-3">
        <div className="col-md-6"><label className="form-label required" htmlFor="name">Debt Name</label><input className="form-control" id="name" name="name" required maxLength={120} defaultValue={debt.name} /><FieldError message={fieldErrors.name?.[0]} /></div>
        <div className="col-md-6"><label className="form-label required" htmlFor="creditor_name">Creditor Name</label><input className="form-control" id="creditor_name" name="creditor_name" required maxLength={120} defaultValue={debt.creditor_name} /><FieldError message={fieldErrors.creditor_name?.[0]} /></div>
        <div className="col-md-6"><label className="form-label" htmlFor="category_id">Debt Category</label><select className="form-select" id="category_id" name="category_id" defaultValue={debt.category_id || ""}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
        <div className="col-md-6"><label className="form-label" htmlFor="status">Status</label><select className="form-select" id="status" name="status" defaultValue={debt.status}><option value="active">Active</option><option value="fully_paid">Fully Paid</option><option value="overdue">Overdue</option><option value="archived">Archived</option></select></div>
        <div className="col-md-4"><label className="form-label required" htmlFor="principal_original">Original Principal (PHP)</label><input className="form-control" id="principal_original" name="principal_original" type="number" min="0.01" step="0.01" required defaultValue={debt.principal_original} /><div className="form-text">Preserved for records; balance is reconstructed from the ledger.</div><FieldError message={fieldErrors.principal_original?.[0]} /></div>
        <div className="col-md-4"><label className="form-label required" htmlFor="borrowed_date">Borrowing Date</label><input className="form-control" id="borrowed_date" name="borrowed_date" type="date" required defaultValue={debt.borrowed_date} /><FieldError message={fieldErrors.borrowed_date?.[0]} /></div>
        <div className="col-md-4"><label className="form-label" htmlFor="due_date">Due Date</label><input className="form-control" id="due_date" name="due_date" type="date" defaultValue={debt.due_date || ""} /></div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Interest Configuration</div></div>
        <div className="col-md-4"><label className="form-label" htmlFor="interest_type">Interest Type</label><select className="form-select" id="interest_type" name="interest_type" defaultValue={rule?.interest_type || "none"}><option value="none">No Interest</option><option value="fixed_amount">Fixed Amount</option><option value="percentage">Percentage</option></select></div>
        <div className="col-md-4"><label className="form-label" htmlFor="rate_percent">Rate (%)</label><input className="form-control" id="rate_percent" name="rate_percent" type="number" min="0" step="0.0001" defaultValue={rule?.rate_percent ?? ""} /><FieldError message={fieldErrors.rate_percent?.[0]} /></div>
        <div className="col-md-4"><label className="form-label" htmlFor="fixed_amount">Fixed Amount (PHP)</label><input className="form-control" id="fixed_amount" name="fixed_amount" type="number" min="0" step="0.01" defaultValue={rule?.fixed_amount ?? ""} /><FieldError message={fieldErrors.fixed_amount?.[0]} /></div>
        <div className="col-md-4"><label className="form-label" htmlFor="frequency">Interest Frequency</label><select className="form-select" id="frequency" name="frequency" defaultValue={rule?.frequency || "monthly"}><option value="one_time">One-time</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>
        <div className="col-md-4"><label className="form-label" htmlFor="calculation_base">Calculation Base</label><select className="form-select" id="calculation_base" name="calculation_base" defaultValue={rule?.calculation_base || "original_principal"}><option value="original_principal">Original Principal</option><option value="remaining_principal">Remaining Principal</option></select></div>
        <div className="col-md-4"><label className="form-label" htmlFor="calculation_method">Calculation Method</label><select className="form-select" id="calculation_method" name="calculation_method" defaultValue={rule?.calculation_method || "simple"}><option value="simple">Simple</option><option value="compounded">Compounded</option></select></div>
        <div className="col-md-4"><label className="form-label" htmlFor="interest_start_date">Interest Start Date</label><input className="form-control" id="interest_start_date" name="interest_start_date" type="date" defaultValue={rule?.start_date || debt.borrowed_date} /></div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Payment Schedule</div></div>
        <div className="col-md-4"><label className="form-label" htmlFor="schedule_type">Schedule Type</label><select className="form-select" id="schedule_type" name="schedule_type" defaultValue={schedule?.schedule_type || "monthly"}><option value="one_time">One-time</option><option value="weekly">Weekly</option><option value="biweekly">Biweekly</option><option value="monthly">Monthly</option></select></div>
        <div className="col-md-4"><label className="form-label" htmlFor="schedule_amount_due">Scheduled Payment (PHP)</label><input className="form-control" id="schedule_amount_due" name="schedule_amount_due" type="number" min="0" step="0.01" defaultValue={schedule?.amount_due ?? ""} /></div>
        <div className="col-md-4"><label className="form-label" htmlFor="schedule_next_due_date">Next Due Date</label><input className="form-control" id="schedule_next_due_date" name="schedule_next_due_date" type="date" defaultValue={schedule?.next_due_date || debt.due_date || ""} /></div>

        <div className="col-12"><label className="form-label" htmlFor="notes">Notes</label><textarea className="form-control" id="notes" name="notes" rows={3} maxLength={2000} defaultValue={debt.notes || ""} /></div>
        <div className="col-12 form-actions"><Submit /><Link className="btn btn-outline-secondary" href={`/debts/${debt.id}`}>Cancel</Link></div>
      </div>
    </form>
  );
}
