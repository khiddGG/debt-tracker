"use client";
import { useFormState, useFormStatus } from "react-dom";
import type { ActionResult } from "@/types";

function Btn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary" type="submit" disabled={pending} aria-busy={pending}>{pending ? "Saving..." : label}</button>;
}

const fieldLabels: Record<string, string> = {
  source: "Source",
  category: "Category",
  amount: "Amount",
  received_date: "Received date",
  name: "Name",
  expense_date: "Expense date",
  month: "Month",
  target_amount: "Target amount",
  target_date: "Target date",
  goal_id: "Savings goal",
  transaction_date: "Transaction date",
  transaction_type: "Transaction type",
};

function labelize(field: string) {
  if (fieldLabels[field]) return fieldLabels[field];
  return field.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function SimpleForm({ actionFn, fields, submitLabel }: { actionFn: any; fields: React.ReactNode; submitLabel: string }) {
  const [state, action] = useFormState<ActionResult | null, FormData>(actionFn, null);
  const fieldErrors = state && !state.ok && state.fieldErrors
    ? Object.entries(state.fieldErrors).flatMap(([field, messages]) => (messages || []).map((message) => ({ field, message })))
    : [];

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {fieldErrors.length > 0 ? (
        <div className="alert alert-danger mb-3" role="alert">
          <div className="fw-semibold mb-1">Review the highlighted details:</div>
          <ul className="mb-0 ps-3">
            {fieldErrors.map((item, index) => <li key={`${item.field}-${item.message}-${index}`}>{labelize(item.field)}: {item.message}</li>)}
          </ul>
        </div>
      ) : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message || "Saved."}</div> : null}
      <div className="row g-3">
        {fields}
        <div className="col-12 form-actions"><Btn label={submitLabel} /></div>
      </div>
    </form>
  );
}
