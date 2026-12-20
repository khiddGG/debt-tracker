"use client";
import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { updateDebtAction } from "@/lib/data/debt-actions";
import type { ActionResult } from "@/types";
import { FieldError } from "@/components/forms/FieldError";
import { formatDate } from "@/lib/dates";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving..." : "Update Debt"}</button>;
}

export default function EditDebtForm({ debt, categories }: { debt: any; categories: { id: string; name: string }[] }) {
  const bound = updateDebtAction.bind(null, debt.id);
  const [state, action] = useFormState<ActionResult | null, FormData>(bound, null);
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Updated."}</div> : null}
      <div className="row g-3">
        <div className="col-md-6">
          <label className="form-label required" htmlFor="creditor_name">Creditor Name</label>
          <input className="form-control" id="creditor_name" name="creditor_name" required maxLength={120} defaultValue={debt.creditor_name} />
          <FieldError message={fieldErrors.creditor_name?.[0]} />
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="category_id">Debt Category</label>
          <select className="form-select" id="category_id" name="category_id" defaultValue={debt.category_id || ""}>
            <option value="">Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="status">Status</label>
          <select className="form-select" id="status" name="status" defaultValue={debt.status}>
            <option value="active">Active</option>
            <option value="fully_paid">Fully Paid</option>
            <option value="overdue">Overdue</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="col-md-4"><div className="metric-label">Original Principal</div><div className="table-title">{debt.principal_original}</div></div>
        <div className="col-md-4"><div className="metric-label">Borrowing Date</div><div className="table-title">{formatDate(debt.borrowed_date)}</div></div>
        <div className="col-12"><div className="form-text">Interest was calculated once when this debt was created. Existing interest, charges, schedules, and payment history are preserved.</div></div>
        <div className="col-12">
          <label className="form-label" htmlFor="notes">Notes</label>
          <textarea className="form-control" id="notes" name="notes" rows={3} maxLength={2000} defaultValue={debt.notes || ""} />
        </div>
        <div className="col-12 form-actions"><Submit /><Link className="btn btn-outline-secondary" href={`/debts/${debt.id}`}>Cancel</Link></div>
      </div>
    </form>
  );
}
