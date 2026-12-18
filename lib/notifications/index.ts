import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, layoutEmail } from "@/lib/email";
import { daysBetween, formatDate, manilaDateString, lastDayOfMonth, isLastDayOfMonth } from "@/lib/dates";
import { formatPHPServer } from "@/lib/format";

type NotifType = "due_7"|"due_3"|"due_1"|"due_today"|"overdue_1"|"advisory_14"|"advisory_29"|"monthly_summary"|"test";

async function alreadySent(idempotencyKey: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("notification_logs").select("id,status").eq("idempotency_key", idempotencyKey).maybeSingle();
  return !!data && data.status === "sent";
}

async function logAndSend(args: { ownerId: string; debtId?: string | null; type: NotifType; recipient: string; subject: string; html: string; text: string; idempotencyKey: string; payload?: any; }) {
  const admin = createAdminClient();
  if (await alreadySent(args.idempotencyKey)) return { skipped: true, reason: "duplicate" };
  // reserve log row to prevent races (unique key)
  const { data: log, error: insErr } = await admin.from("notification_logs").insert({
    owner_id: args.ownerId,
    debt_id: args.debtId || null,
    type: args.type,
    channel: "email",
    recipient: args.recipient,
    subject: args.subject,
    payload: args.payload || null,
    status: "failed",
    idempotency_key: args.idempotencyKey,
    error: "pending",
  }).select("id").single();
  if (insErr) {
    // unique violation => duplicate
    return { skipped: true, reason: "duplicate" };
  }
  try {
    await sendEmail({ to: args.recipient, subject: args.subject, html: args.html, text: args.text });
    await admin.from("notification_logs").update({ status: "sent", error: null, sent_at: new Date().toISOString() }).eq("id", log.id);
    return { sent: true };
  } catch (e: any) {
    await admin.from("notification_logs").update({ status: "failed", error: e?.message || "Send failed" }).eq("id", log.id);
    return { sent: false, error: e?.message || "Send failed" };
  }
}

function priorityForDays(days: number) {
  if (days < 0 || days <= 3) return "Critical";
  if (days <= 7) return "High";
  if (days <= 15) return "Medium";
  return "Low";
}

export async function runNotifications(options?: { forceTest?: boolean; ownerId?: string }) {
  const admin = createAdminClient();
  const today = manilaDateString();
  const results: any[] = [];

  const { data: profiles } = await admin.from("profiles").select("id,email,is_owner").eq("is_owner", true);
  for (const profile of (profiles || [])) {
    if (options?.ownerId && options.ownerId !== profile.id) continue;
    // ensure prefs
    let { data: prefs } = await admin.from("notification_preferences").select("*").eq("owner_id", profile.id).maybeSingle();
    if (!prefs) {
      const { data: created } = await admin.from("notification_preferences").insert({ owner_id: profile.id, recipient_email: profile.email }).select("*").single();
      prefs = created;
    }
    if (!prefs) continue;
    const recipient = prefs.recipient_email || profile.email;
    const { data: debts } = await admin.from("debts").select("id,name,creditor_name,current_balance,status,due_date").eq("owner_id", profile.id);
    const { data: schedules } = await admin.from("payment_schedules").select("*, debts(name,creditor_name,current_balance,status,due_date)").eq("owner_id", profile.id).eq("is_active", true);

    const activeSchedules = (schedules || []).filter((s: any) => s.debts && s.debts.status !== "archived" && s.debts.status !== "fully_paid" && Number(s.debts.current_balance) > 0);

    // Reminders
    if (prefs.reminders_enabled) {
      const reminderDays: number[] = prefs.reminder_days || [7,3,1];
      for (const s of activeSchedules) {
        const due = s.next_due_date;
        if (!due) continue;
        const days = daysBetween(today, due);
        const debt = s.debts;
        const amountDue = s.amount_due ? formatPHPServer(s.amount_due) : "Not configured";
        const balance = formatPHPServer(debt.current_balance);
        const commonRows: [string,string][] = [
          ["Creditor", debt.creditor_name],
          ["Debt", debt.name],
          ["Amount Due", amountDue],
          ["Current Outstanding Balance", balance],
          ["Due Date", formatDate(due)],
          ["Days Remaining", String(days)],
          ["Payment Status", days < 0 ? "Overdue" : days === 0 ? "Due today" : "Upcoming"],
        ];

        const sendReminder = async (type: NotifType, label: string) => {
          const key = `${type}:${s.debt_id}:${due}:${today}`;
          const { html, text } = layoutEmail(label, `This is an automated reminder for your scheduled payment obligation.`, commonRows, "This notification is informational only. No payment has been recorded automatically.");
          const r = await logAndSend({ ownerId: profile.id, debtId: s.debt_id, type, recipient, subject: `${label}: ${debt.name}`, html, text, idempotencyKey: key, payload: { due, days } });
          results.push({ type, debt: debt.name, ...r });
        };

        if (reminderDays.includes(days) && days > 0) {
          const type = days === 7 ? "due_7" : days === 3 ? "due_3" : days === 1 ? "due_1" : null;
          if (type) await sendReminder(type as NotifType, `Payment Reminder (${days} day${days === 1 ? "" : "s"} before due date)`);
        }
        if (days === 0) await sendReminder("due_today", "Payment Due Today");
        if (days === -1) await sendReminder("overdue_1", "Overdue Payment Reminder");
      }
    }

    // Advisory 14th / 29th
    const manilaDay = Number(today.slice(8, 10));
    const manilaMonth = Number(today.slice(5, 7));
    const manilaYear = Number(today.slice(0, 4));
    const lastDay = lastDayOfMonth(manilaYear, manilaMonth);
    const lastDayNum = Number(lastDay.slice(8, 10));
    const is14 = manilaDay === 14;
    const is29 = manilaDay === 29;
    const isFebFallbackDay = manilaMonth === 2 && prefs.feb29_fallback === "last_day" && manilaDay === lastDayNum && lastDayNum < 29;
    const shouldAdvisory14 = is14 && prefs.advisory_14_enabled;
    const shouldAdvisory29 = (is29 && prefs.advisory_29_enabled) || (isFebFallbackDay && prefs.advisory_29_enabled);

    if (shouldAdvisory14 || shouldAdvisory29) {
      const advisoryType: NotifType = shouldAdvisory14 ? "advisory_14" : "advisory_29";
      const windowDays = prefs.advisory_window_days ?? 15;
      const candidates = activeSchedules.map((s: any) => {
        const days = daysBetween(today, s.next_due_date);
        return { ...s, days, priority: priorityForDays(days) };
      }).filter((s: any) => s.days < 0 || s.days <= windowDays)
        .sort((a: any, b: any) => a.days - b.days);

      if (candidates.length > 0) {
        const total = candidates.reduce((sum: number, c: any) => sum + Number(c.amount_due || 0), 0);
        const lines: [string,string][] = [];
        candidates.forEach((c: any, idx: number) => {
          lines.push([`${idx + 1}. ${c.debts.creditor_name} - ${c.debts.name}`, `${c.amount_due ? formatPHPServer(c.amount_due) : "Amount not configured"} | Balance: ${formatPHPServer(c.debts.current_balance)} | Due: ${formatDate(c.next_due_date)} | Days: ${c.days} | Priority: ${c.priority}`]);
        });
        lines.push(["Total amount to prepare (configured amounts)", formatPHPServer(total)]);
        const label = shouldAdvisory14 ? "Payment Advisory (14th)" : "Payment Advisory (29th/Month-end)";
        const { html, text } = layoutEmail(label, "Review these upcoming and overdue obligations and prepare payments where appropriate.", lines, "This advisory is informational only. No payment has been recorded automatically. Priority rules: Critical = overdue or due within 3 days, High = due within 7 days, Medium = due within 15 days, Low = beyond 15 days.");
        const key = `${advisoryType}:${today}:${profile.id}`;
        const r = await logAndSend({ ownerId: profile.id, type: advisoryType, recipient, subject: `Payment Advisory - Upcoming Financial Obligations`, html, text, idempotencyKey: key, payload: { count: candidates.length, total } });
        results.push({ type: advisoryType, ...r });
      } else {
        results.push({ type: advisoryType, skipped: true, reason: "no-items" });
      }
    }

    // Monthly summary on 1st
    if (prefs.monthly_summary_enabled && manilaDay === 1) {
      // previous month range
      const prevMonthEnd = new Date(`${today}T00:00:00Z`);
      prevMonthEnd.setUTCDate(0); // last day of previous month
      const prevEnd = prevMonthEnd.toISOString().slice(0, 10);
      const prevStart = prevEnd.slice(0, 7) + "-01";
      const [{ data: monthPayments }, { data: monthInterest }, { data: monthIncomes }, { data: monthExpenses }, { data: activeDebts }] = await Promise.all([
        admin.from("payments").select("amount,voided_at,payment_date").eq("owner_id", profile.id).gte("payment_date", prevStart).lte("payment_date", prevEnd),
        admin.from("interest_entries").select("amount,is_void,period_end").eq("owner_id", profile.id).gte("period_end", prevStart).lte("period_end", prevEnd),
        admin.from("incomes").select("amount,received_date").eq("owner_id", profile.id).gte("received_date", prevStart).lte("received_date", prevEnd),
        admin.from("expenses").select("amount,expense_date").eq("owner_id", profile.id).gte("expense_date", prevStart).lte("expense_date", prevEnd),
        admin.from("debts").select("current_balance,status,due_date").eq("owner_id", profile.id),
      ]);
      const totalOutstanding = (activeDebts || []).filter((d: any) => d.status !== "archived").reduce((s: number, d: any) => s + Number(d.current_balance), 0);
      const totalInterest = (monthInterest || []).filter((i: any) => !i.is_void).reduce((s: number, i: any) => s + Number(i.amount), 0);
      const totalPaymentsMade = (monthPayments || []).filter((p: any) => !p.voided_at).reduce((s: number, p: any) => s + Number(p.amount), 0);
      const totalIncome = (monthIncomes || []).reduce((s: number, i: any) => s + Number(i.amount), 0);
      const totalExpenses = (monthExpenses || []).reduce((s: number, e: any) => s + Number(e.amount), 0);
      const upcomingCount = (activeDebts || []).filter((d: any) => d.status === "active" && d.due_date && d.due_date >= today).length;
      const overdueCount = (activeDebts || []).filter((d: any) => (d.status === "active" || d.status === "overdue") && d.due_date && d.due_date < today && Number(d.current_balance) > 0).length;
      const rows: [string,string][] = [
        ["Period", `${prevStart} to ${prevEnd}`],
        ["Total Outstanding Debt", formatPHPServer(totalOutstanding)],
        ["Total Interest Accumulated (Period)", formatPHPServer(totalInterest)],
        ["Payments Made Last Month", formatPHPServer(totalPaymentsMade)],
        ["Upcoming Payments (count)", String(upcomingCount)],
        ["Overdue Obligations (count)", String(overdueCount)],
        ["Monthly Income", formatPHPServer(totalIncome)],
        ["Monthly Expenses", formatPHPServer(totalExpenses)],
        ["Remaining Budget (Income - Expenses - Debt Payments)", formatPHPServer(totalIncome - totalExpenses - totalPaymentsMade)],
      ];
      const { html, text } = layoutEmail("Monthly Financial Summary", "Here is your monthly financial summary.", rows, "This summary is informational and based on records stored in your tracker.");
      const key = `monthly_summary:${prevStart}:${profile.id}`;
      const r = await logAndSend({ ownerId: profile.id, type: "monthly_summary", recipient, subject: `Monthly Financial Summary - ${prevStart.slice(0,7)}`, html, text, idempotencyKey: key, payload: { prevStart, prevEnd } });
      results.push({ type: "monthly_summary", ...r });
    }
  }

  return { ok: true, today, results };
}

export async function sendTestEmail(ownerId: string) {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id,email").eq("id", ownerId).single();
  const { data: prefs } = await admin.from("notification_preferences").select("recipient_email").eq("owner_id", ownerId).maybeSingle();
  const recipient = prefs?.recipient_email || profile?.email;
  if (!recipient) return { ok: false, error: "No recipient email configured." };
  const today = manilaDateString();
  const { html, text } = layoutEmail("Test Email", "This is a test email from your Personal Finance & Debt Tracker.", [
    ["Status", "Email delivery is configured"],
    ["Date", formatDate(today)],
    ["Recipient", recipient],
  ], "If you received this message, Resend delivery is working.");
  const key = `test:${ownerId}:${Date.now()}`;
  const r = await logAndSend({ ownerId, type: "test", recipient, subject: "Test Email - Personal Finance & Debt Tracker", html, text, idempotencyKey: key });
  if ((r as any).sent) return { ok: true };
  return { ok: false, error: (r as any).error || "Failed to send test email." };
}
