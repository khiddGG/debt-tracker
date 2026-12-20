"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { settingsSchema } from "@/lib/validation/schemas";
import { sendTestEmail } from "@/lib/notifications";
import type { ActionResult } from "@/types";

export async function saveSettingsAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const raw = Object.fromEntries(formData.entries());
  // normalize booleans/arrays/numbers
  const defaultScheduleDayRaw = String(raw.default_schedule_day_of_month || "").trim();
  const payload = {
    recipient_email: String(raw.recipient_email || ""),
    reminders_enabled: raw.reminders_enabled === "on",
    reminder_days: String(raw.reminder_days || "7,3,1").split(",").map(s => Number(s.trim())).filter(n => !Number.isNaN(n)),
    advisory_14_enabled: raw.advisory_14_enabled === "on",
    advisory_29_enabled: raw.advisory_29_enabled === "on",
    advisory_window_days: Number(raw.advisory_window_days || 15),
    monthly_summary_enabled: raw.monthly_summary_enabled === "on",
    feb29_fallback: String(raw.feb29_fallback || "last_day"),
    send_hour_manila: Number(raw.send_hour_manila || 8),
    default_payment_method: String(raw.default_payment_method || "Cash"),
    default_allocation_mode: String(raw.default_allocation_mode || "interest_first"),
    theme: String(raw.theme || "light"),
    date_format: String(raw.date_format || "MMM d, yyyy"),
    default_schedule_type: String(raw.default_schedule_type || "none"),
    default_schedule_day_of_month: defaultScheduleDayRaw ? Number(defaultScheduleDayRaw) : undefined,
  };
  const parsed = settingsSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Please correct the settings form.", fieldErrors: parsed.error.flatten().fieldErrors as any };
  const v = parsed.data;
  const admin = createAdminClient();
  const { error: pErr } = await admin.from("notification_preferences").upsert({
    owner_id: profile.id,
    recipient_email: v.recipient_email,
    reminders_enabled: v.reminders_enabled,
    reminder_days: v.reminder_days,
    advisory_14_enabled: v.advisory_14_enabled,
    advisory_29_enabled: v.advisory_29_enabled,
    advisory_window_days: v.advisory_window_days,
    monthly_summary_enabled: v.monthly_summary_enabled,
    feb29_fallback: v.feb29_fallback,
    send_hour_manila: v.send_hour_manila,
  });
  if (pErr) return { ok: false, error: pErr.message };
  const settingsPayload: any = {
    owner_id: profile.id,
    default_payment_method: v.default_payment_method,
    default_allocation_mode: v.default_allocation_mode,
    theme: v.theme,
    date_format: v.date_format,
    currency: "PHP",
    timezone: "Asia/Manila",
    default_schedule_type: v.default_schedule_type,
    default_schedule_day_of_month: v.default_schedule_type === "monthly" || v.default_schedule_type === "one_time" ? (v.default_schedule_day_of_month ?? null) : null,
  };
  let { error: sErr } = await admin.from("app_settings").upsert(settingsPayload);
  if (sErr && /default_schedule_/.test(sErr.message)) {
    const legacy = { ...settingsPayload };
    delete legacy.default_schedule_type;
    delete legacy.default_schedule_day_of_month;
    ({ error: sErr } = await admin.from("app_settings").upsert(legacy));
  }
  if (sErr) return { ok: false, error: sErr.message };
  await admin.from("audit_logs").insert({ owner_id: profile.id, entity_type: "settings", entity_id: profile.id, action: "update", after: v });
  revalidatePath("/settings");
  return { ok: true, data: undefined, message: "Settings saved." };
}

export async function sendTestEmailAction(): Promise<ActionResult> {
  const { profile } = await requireOwner();
  const res = await sendTestEmail(profile.id);
  revalidatePath("/settings");
  if (!res.ok) return { ok: false, error: res.error || "Failed to send test email." };
  return { ok: true, data: undefined, message: "Test email sent." };
}
