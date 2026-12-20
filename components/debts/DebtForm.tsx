"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { createDebtAction } from "@/lib/data/debt-actions";
import { FieldError } from "@/components/forms/FieldError";
import { formatPHP } from "@/lib/calculations/money";
import { upfrontInterestAmount, initialTotalOwed, firstDueDate } from "@/lib/calculations/upfront-interest";
import { formatDate, manilaDateString } from "@/lib/dates";

type DebtFormState = { ok: false; error: string; fieldErrors?: Record<string, string[]> } | { ok: true; data: { id: string }; message?: string } | null;

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving..." : "Save Debt"}</button>;
}

export default function DebtForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action] = useFormState<DebtFormState, FormData>(createDebtAction as any, null);
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("");
  const [interestType, setInterestType] = useState<"none" | "percentage">("percentage");
  const [borrowedDate, setBorrowedDate] = useState(manilaDateString());

  const preview = useMemo(() => {
    const p = /^\d+(\.\d{1,2})?$/.test(principal) ? principal : "0.00";
    const r = /^\d+(\.\d{1,4})?$/.test(rate) ? rate : "0";
    const interest = upfrontInterestAmount({ principal: p, interestType, ratePercent: r });
    const total = initialTotalOwed(p, interest);
    const nextDue = /^\d{4}-\d{2}-\d{2}$/.test(borrowedDate) ? firstDueDate(borrowedDate) : null;
    return { principal: p, interest, total, nextDue };
  }, [principal, rate, interestType, borrowedDate]);

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Debt saved."}</div> : null}
      <div className="row g-3">
        <div className="col-12"><div className="section-title">Debt Information</div></div>
        <div className="col-md-6">
          <label className="form-label required" htmlFor="creditor_name">Creditor Name</label>
          <input className="form-control" id="creditor_name" name="creditor_name" required maxLength={120} />
          <FieldError message={fieldErrors.creditor_name?.[0]} />
        </div>
        <div className="col-md-3">
          <label className="form-label" htmlFor="category_id">Debt Category</label>
          <select className="form-select" id="category_id" name="category_id" defaultValue="">
            <option value="">Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        <div className="col-md-3">
          <label className="form-label" htmlFor="status">Status</label>
          <select className="form-select" id="status" name="status" defaultValue="active">
            <option value="active">Active</option>
            <option value="fully_paid">Fully Paid</option>
            <option value="overdue">Overdue</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="col-md-6">
          <label className="form-label required" htmlFor="principal_original">Original Principal (PHP)</label>
          <input className="form-control" id="principal_original" name="principal_original" type="number" min="0.01" step="0.01" required value={principal} onChange={(e) => setPrincipal(e.target.value)} />
          <FieldError message={fieldErrors.principal_original?.[0]} />
        </div>
        <div className="col-md-6">
          <label className="form-label required" htmlFor="borrowed_date">Borrowing Date</label>
          <input className="form-control" id="borrowed_date" name="borrowed_date" type="date" required value={borrowedDate} onChange={(e) => setBorrowedDate(e.target.value)} />
          <div className="form-text">Defaults to today. Next due date is generated from this date.</div>
          <FieldError message={fieldErrors.borrowed_date?.[0]} />
        </div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Interest Configuration</div></div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="interest_type">Interest Type</label>
          <select className="form-select" id="interest_type" name="interest_type" value={interestType} onChange={(e) => setInterestType(e.target.value as "none" | "percentage") }>
            <option value="none">No Interest</option>
            <option value="percentage">Percentage</option>
          </select>
          <div className="form-text">Interest is applied once when the debt is created.</div>
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="rate_percent">Interest Rate (%)</label>
          <input className="form-control" id="rate_percent" name="rate_percent" type="number" min="0" step="0.0001" placeholder="10" value={rate} onChange={(e) => setRate(e.target.value)} disabled={interestType === "none"} required={interestType === "percentage"} />
          <FieldError message={fieldErrors.rate_percent?.[0]} />
        </div>

        <div className="col-12">
          <div className="card preview-card">
            <div className="card-header"><span>Automatic Computation Preview</span><span className="preview-status">Live estimate</span></div>
            <div className="card-body">
              <div className="row g-3">
                <div className="col-md-3"><div className="metric-label">Original Principal</div><div className="metric-value money">{formatPHP(preview.principal)}</div></div>
                <div className="col-md-3"><div className="metric-label">One-Time Interest</div><div className="metric-value money">{formatPHP(preview.interest)}</div></div>
                <div className="col-md-3"><div className="metric-label">Initial Total Amount Owed</div><div className="metric-value money preview-remaining">{formatPHP(preview.total)}</div></div>
                <div className="col-md-3"><div className="metric-label">Next Due Date</div><div className="table-title">{preview.nextDue ? formatDate(preview.nextDue) : "Enter borrowing date"}</div><div className="form-text">System-generated monthly reminder.</div></div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Notes (Optional)</div></div>
        <div className="col-12">
          <label className="form-label" htmlFor="notes">Notes</label>
          <textarea className="form-control" id="notes" name="notes" rows={3} maxLength={2000} />
        </div>
        <div className="col-12 form-actions"><Submit /><Link className="btn btn-outline-secondary" href="/debts">Cancel</Link></div>
      </div>
    </form>
  );
}
