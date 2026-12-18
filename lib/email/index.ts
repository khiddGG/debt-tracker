import { createAdminClient } from "@/lib/supabase/admin";

type SendArgs = { to: string; subject: string; html: string; text: string };

export async function sendEmail({ to, subject, html, text }: SendArgs) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "Finance Tracker <onboarding@resend.dev>";
  if (!key) throw new Error("RESEND_API_KEY is not configured.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Resend request failed (${res.status})`);
  }
  return data;
}

export function layoutEmail(title: string, intro: string, rows: [string, string][], footer?: string) {
  const rowHtml = rows.map(([k, v]) => `<tr><td style="padding:8px 0;color:#6B7280;font-size:13px;vertical-align:top;width:180px;">${escapeHtml(k)}</td><td style="padding:8px 0;color:#20242B;font-size:13px;font-weight:600;vertical-align:top;">${escapeHtml(v)}</td></tr>`).join("");
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F8F9FA;font-family:Arial,sans-serif;color:#20242B;">
  <div style="max-width:640px;margin:0 auto;padding:24px;">
    <div style="background:#FFFFFF;border:1px solid #E5E7EB;padding:24px;">
      <div style="font-size:12px;color:#6B7280;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px;">Personal Finance & Debt Tracker</div>
      <h1 style="font-size:20px;margin:0 0 12px 0;color:#20242B;">${escapeHtml(title)}</h1>
      <p style="font-size:14px;line-height:1.6;color:#20242B;margin:0 0 16px 0;">${escapeHtml(intro)}</p>
      <table style="width:100%;border-collapse:collapse;">${rowHtml}</table>
      ${footer ? `<p style="font-size:12px;line-height:1.6;color:#6B7280;margin:20px 0 0 0;">${escapeHtml(footer)}</p>` : ""}
    </div>
  </div></body></html>`;
  const text = `${title}\n\n${intro}\n\n${rows.map(([k,v]) => `${k}: ${v}`).join("\n")}${footer ? `\n\n${footer}` : ""}`;
  return { html, text };
}

export function escapeHtml(s: string) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
