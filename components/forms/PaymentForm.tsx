"use client";
import { useEffect, useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { recordPaymentAction } from "@/lib/data/payment-actions";
import { getPaymentPreviewAction } from "@/lib/data/payment-preview-action";
import type { PaymentPreview } from "@/types";
import { formatPHP } from "@/lib/calculations/money";
import { formatDate, manilaDateString } from "@/lib/dates";
import type { ActionResult } from "@/types";
import { FieldError } from "@/components/forms/FieldError";

function Submit({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary" type="submit" disabled={pending || disabled} aria-busy={pending}>{pending ? "Recording..." : "Record Payment"}</button>;
}

const empty: PaymentPreview = {
  currentBalance: "0.00",
  paymentAmount: "0.00",
  remainingBalance: "0.00",
  nextDueDate: null,
  note: "",
  overpayment: false,
};

export default function PaymentForm({ debts, defaultDebtId }: { debts: { id: string; name: string; creditor_name: string; current_balance: string }[]; defaultDebtId?: string }) {
  const [state, action] = useFormState<ActionResult | null, FormData>(recordPaymentAction, null);
  const [debtId, setDebtId] = useState(defaultDebtId || "");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(manilaDateString());
  const [preview, setPreview] = useState<PaymentPreview>(empty);
  const [loading, startTransition] = useTransition();
  const [submissionKey, setSubmissionKey] = useState("");
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};

  useEffect(() => {
    setSubmissionKey(crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (state && state.ok) setSubmissionKey(crypto.randomUUID());
  }, [state]);

  useEffect(() => {
    if (!debtId) { setPreview(empty); return; }
    const handle = setTimeout(() => {
      startTransition(async () => {
        const res = await getPaymentPreviewAction({ debtId, amount: amount || "0", paymentDate });
        if (res.ok) setPreview(res.data);
      });
    }, 150);
    return () => clearTimeout(handle);
  }, [debtId, amount, paymentDate]);

  const canSubmit = !!debtId && Number(amount) > 0 && !preview.overpayment;

  return (
    <form action={action}>
      <input type="hidden" name="submission_key" value={submissionKey} />
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Payment recorded."}</div> : null}
      <div className="row g-3">
        <div className="col-md-4">
          <label className="form-label required" htmlFor="debt_id">Debt</label>
          <select className="form-select" id="debt_id" name="debt_id" value={debtId} onChange={(e) => setDebtId(e.target.value)} required>
            <option value="">Select debt</option>
            {debts.map((debt) => <option key={debt.id} value={debt.id}>{debt.name} - {debt.creditor_name}</option>)}
          </select>
          <FieldError message={fieldErrors.debt_id?.[0]} />
        </div>
        <div className="col-md-4">
          <label className="form-label required" htmlFor="amount">Payment Amount (PHP)</label>
          <input className="form-control" id="amount" name="amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          <FieldError message={fieldErrors.amount?.[0] || (preview.overpayment ? "Payment exceeds current outstanding balance." : undefined)} />
        </div>
        <div className="col-md-4">
          <label className="form-label required" htmlFor="payment_date">Payment Date</label>
          <input className="form-control" id="payment_date" name="payment_date" type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          <div className="form-text">Defaults to today (Asia/Manila).</div>
          <FieldError message={fieldErrors.payment_date?.[0]} />
        </div>

        <div className="col-12">
          <div className="card preview-card">
            <div className="card-header"><span>Payment Preview</span><span className="preview-status">{loading ? "Updating" : "Live estimate"}</span></div>
            <div className="card-body">
              {!debtId ? <div className="text-note">Select a debt and enter a payment amount to see the projected balance.</div> : (
                <div className="row g-3">
                  <div className="col-md-3"><div className="metric-label">Current Outstanding Balance</div><div className="metric-value money">{formatPHP(preview.currentBalance)}</div></div>
                  <div className="col-md-3"><div className="metric-label">Payment Amount</div><div className="metric-value money">{formatPHP(preview.paymentAmount)}</div></div>
                  <div className="col-md-3"><div className="metric-label">Remaining Balance</div><div className="metric-value money preview-remaining">{formatPHP(preview.remainingBalance)}</div></div>
                  <div className="col-md-3"><div className="metric-label">Next Automatically Generated Due Date</div><div className="table-title">{preview.nextDueDate ? formatDate(preview.nextDueDate) : "No future due date"}</div><div className="form-text">System-generated reminder.</div></div>
                  {preview.note ? <div className="col-12"><div className="preview-note">{preview.note}</div></div> : null}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12">
          <label className="form-label" htmlFor="notes">Notes</label>
          <textarea className="form-control" id="notes" name="notes" rows={2} maxLength={2000} />
        </div>
        <div className="col-12 form-actions"><Submit disabled={!canSubmit} /></div>
      </div>
    </form>
  );
}
