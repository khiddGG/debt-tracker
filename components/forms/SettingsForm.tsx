"use client";
import { useFormState, useFormStatus } from "react-dom";
import { saveSettingsAction, sendTestEmailAction } from "@/lib/data/settings-actions";
import type { ActionResult } from "@/types";
import { FieldError } from "@/components/forms/FieldError";
import { PendingSubmitButton } from "@/components/forms/ConfirmSubmitButton";

function SaveBtn() {
  const { pending } = useFormStatus();
  return <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Saving..." : "Save Settings"}</button>;
}

export function SettingsForm({ prefs, app }: { prefs: any; app: any }) {
  const [state, action] = useFormState<ActionResult | null, FormData>(saveSettingsAction, null);
  const fieldErrors = state && !state.ok && state.fieldErrors ? state.fieldErrors : {};

  return (
    <form action={action}>
      {state && !state.ok ? <div className="alert alert-danger mb-3" role="alert">{state.error}</div> : null}
      {state && state.ok ? <div className="alert alert-success mb-3" role="status">{state.message}</div> : null}
      <div className="row g-3">
        <div className="col-md-6"><label className="form-label required" htmlFor="recipient_email">Recipient Email</label><input className="form-control" id="recipient_email" name="recipient_email" type="email" defaultValue={prefs?.recipient_email || ""} required /><FieldError message={fieldErrors.recipient_email?.[0]} /></div>
        <div className="col-md-3"><label className="form-label required" htmlFor="send_hour_manila">Send Hour (Manila)</label><input className="form-control" id="send_hour_manila" name="send_hour_manila" type="number" min="0" max="23" defaultValue={prefs?.send_hour_manila ?? 8} required /></div>
        <div className="col-md-3"><label className="form-label required" htmlFor="advisory_window_days">Advisory Window (days)</label><input className="form-control" id="advisory_window_days" name="advisory_window_days" type="number" min="1" max="90" defaultValue={prefs?.advisory_window_days ?? 15} required /></div>
        <div className="col-md-6"><label className="form-label" htmlFor="reminder_days">Reminder Days</label><input className="form-control" id="reminder_days" name="reminder_days" defaultValue={(prefs?.reminder_days || [7, 3, 1]).join(",")} /><div className="form-text">Comma-separated days before due date.</div></div>
        <div className="col-md-3"><label className="form-label" htmlFor="feb29_fallback">Feb 29 Fallback</label><select className="form-select" id="feb29_fallback" name="feb29_fallback" defaultValue={prefs?.feb29_fallback || "last_day"}><option value="last_day">Last day of February</option><option value="skip">Skip</option></select></div>
        <div className="col-md-3"><label className="form-label" htmlFor="default_payment_method">Default Payment Method</label><select className="form-select" id="default_payment_method" name="default_payment_method" defaultValue={app?.default_payment_method || "Cash"}><option>Cash</option><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Other</option></select></div>
        <div className="col-md-3"><label className="form-label" htmlFor="default_allocation_mode">Default Allocation</label><select className="form-select" id="default_allocation_mode" name="default_allocation_mode" defaultValue={app?.default_allocation_mode || "interest_first"}><option value="interest_first">Interest First</option><option value="principal_first">Principal First</option><option value="manual">Manual</option></select></div>
        <div className="col-md-3"><label className="form-label" htmlFor="theme">Theme</label><select className="form-select" id="theme" name="theme" defaultValue={app?.theme || "light"}><option value="light">Light</option><option value="dark">Dark (reserved)</option></select></div>
        <div className="col-md-3"><label className="form-label" htmlFor="date_format">Date Format</label><input className="form-control" id="date_format" name="date_format" defaultValue={app?.date_format || "MMM d, yyyy"} /></div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Default Repayment Schedule</div></div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="default_schedule_type">Default Schedule</label>
          <select className="form-select" id="default_schedule_type" name="default_schedule_type" defaultValue={app?.default_schedule_type || "none"}>
            <option value="none">No automatic schedule</option>
            <option value="monthly">Monthly</option>
            <option value="biweekly">Every 2 weeks</option>
            <option value="weekly">Weekly</option>
            <option value="one_time">One-time</option>
          </select>
          <div className="form-text">Applied to newly created debts only. Existing schedules are not changed.</div>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="default_schedule_day_of_month">Default Due Day (Monthly/One-time)</label>
          <input className="form-control" id="default_schedule_day_of_month" name="default_schedule_day_of_month" type="number" min="1" max="31" defaultValue={app?.default_schedule_day_of_month ?? ""} placeholder="Uses borrowing day when blank" />
          <div className="form-text">For months without this day, the last valid day is used.</div>
        </div>
        <div className="col-md-4">
          <div className="form-text" style={{ marginTop: 30 }}>Automatically derived dates are marked as estimates and can be corrected from debt details.</div>
        </div>

        <div className="col-12"><hr className="form-divider" /><div className="section-title">Notification Events</div></div>
        <div className="col-md-3"><div className="form-check"><input className="form-check-input" type="checkbox" id="reminders_enabled" name="reminders_enabled" defaultChecked={prefs?.reminders_enabled ?? true} /><label className="form-check-label" htmlFor="reminders_enabled">Due date reminders</label></div></div>
        <div className="col-md-3"><div className="form-check"><input className="form-check-input" type="checkbox" id="advisory_14_enabled" name="advisory_14_enabled" defaultChecked={prefs?.advisory_14_enabled ?? true} /><label className="form-check-label" htmlFor="advisory_14_enabled">14th advisory</label></div></div>
        <div className="col-md-3"><div className="form-check"><input className="form-check-input" type="checkbox" id="advisory_29_enabled" name="advisory_29_enabled" defaultChecked={prefs?.advisory_29_enabled ?? true} /><label className="form-check-label" htmlFor="advisory_29_enabled">29th advisory</label></div></div>
        <div className="col-md-3"><div className="form-check"><input className="form-check-input" type="checkbox" id="monthly_summary_enabled" name="monthly_summary_enabled" defaultChecked={prefs?.monthly_summary_enabled ?? true} /><label className="form-check-label" htmlFor="monthly_summary_enabled">Monthly summary</label></div></div>

        <div className="col-12 form-actions"><SaveBtn /></div>
      </div>
    </form>
  );
}

export function TestEmailButton() {
  const [state, action] = useFormState<ActionResult | null, FormData>(async () => sendTestEmailAction(), null);
  return (
    <form action={action} className="d-flex align-items-center gap-3 flex-wrap">
      <PendingSubmitButton className="btn btn-outline-secondary" pendingLabel="Sending...">Send Test Email</PendingSubmitButton>
      {state && !state.ok ? <span className="form-status text-danger-custom" role="alert">{state.error}</span> : null}
      {state && state.ok ? <span className="form-status text-accent" role="status">{state.message}</span> : null}
    </form>
  );
}
