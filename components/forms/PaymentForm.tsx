"use client";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { recordPaymentAction } from "@/lib/data/payment-actions";
import type { ActionResult } from "@/types";
import { FieldError } from "@/components/forms/FieldError";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Recording..." : "Record Payment"}</button>;
}

export default function PaymentForm({ debts, defaultDebtId }: { debts: { id: string; name: string; creditor_name: string; current_balance: string }[]; defaultDebtId?: string }) {
  const [state, action] = useFormState<ActionResult | null, FormData>(recordPaymentAction, null);
  const [allocationMode, setAllocationMode] = useState("interest_first");
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Payment recorded."}</div> : null}
      <div className="row g-3">
        <div className="col-md-6">
          <label className="form-label required" htmlFor="debt_id">Debt</label>
          <select className="form-select" id="debt_id" name="debt_id" defaultValue={defaultDebtId || ""} required>
            <option value="">Select debt</option>
            {debts.map((debt) => <option key={debt.id} value={debt.id}>{debt.name} — {debt.creditor_name} (Balance: PHP {Number(debt.current_balance).toFixed(2)})</option>)}
          </select>
          <FieldError message={fieldErrors.debt_id?.[0]} />
        </div>
        <div className="col-md-3">
          <label className="form-label required" htmlFor="amount">Payment Amount (PHP)</label>
          <input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required />
          <FieldError message={fieldErrors.amount?.[0]} />
        </div>
        <div className="col-md-3">
          <label className="form-label required" htmlFor="payment_date">Payment Date</label>
          <input className="form-control" id="payment_date" name="payment_date" type="date" required />
          <FieldError message={fieldErrors.payment_date?.[0]} />
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="method">Payment Method</label>
          <select className="form-select" id="method" name="method" defaultValue="Cash">
            <option>Cash</option><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Other</option>
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="allocation_mode">Allocation Mode</label>
          <select className="form-select" id="allocation_mode" name="allocation_mode" aria-describedby="allocation-help" value={allocationMode} onChange={(event) => setAllocationMode(event.target.value)}>
            <option value="interest_first">Interest First</option>
            <option value="principal_first">Principal First</option>
            <option value="manual">Manual Allocation</option>
          </select>
          <div id="allocation-help" className="form-text">Automatic modes allocate using the saved debt rules.</div>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="reference_number">Reference Number</label>
          <input className="form-control" id="reference_number" name="reference_number" maxLength={120} />
        </div>

        {allocationMode === "manual" ? (
          <>
            <div className="col-12"><hr className="form-divider" /><div className="section-title">Manual Allocation</div><div className="form-text">Enter the exact interest, charges, and principal breakdown.</div></div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="manual_interest">Interest (PHP)</label>
              <input className="form-control" id="manual_interest" name="manual_interest" type="number" min="0" step="0.01" />
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="manual_charge">Charges (PHP)</label>
              <input className="form-control" id="manual_charge" name="manual_charge" type="number" min="0" step="0.01" />
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="manual_principal">Principal (PHP)</label>
              <input className="form-control" id="manual_principal" name="manual_principal" type="number" min="0" step="0.01" />
            </div>
          </>
        ) : null}
        <div className="col-12">
          <label className="form-label" htmlFor="notes">Notes</label>
          <textarea className="form-control" id="notes" name="notes" rows={2} />
        </div>
        <div className="col-12 form-actions"><Submit /></div>
      </div>
    </form>
  );
}
