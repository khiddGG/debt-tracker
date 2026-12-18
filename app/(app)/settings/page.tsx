import { requireOwner } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/dates";
import { SettingsForm, TestEmailButton } from "@/components/forms/SettingsForm";

export default async function SettingsPage() {
  const { profile } = await requireOwner();
  const admin = createAdminClient();

  const [prefsResult, appResult, logsResult] = await Promise.all([
    admin.from("notification_preferences").select("*").eq("owner_id", profile.id).maybeSingle(),
    admin.from("app_settings").select("*").eq("owner_id", profile.id).maybeSingle(),
    admin.from("notification_logs").select("id,type,subject,status,created_at").eq("owner_id", profile.id).order("created_at", { ascending: false }).limit(50),
  ]);

  let prefs = prefsResult.data;
  let app = appResult.data;
  if (!prefs || !app) {
    await Promise.all([
      prefs ? Promise.resolve() : admin.from("notification_preferences").insert({ owner_id: profile.id, recipient_email: profile.email }).select("*").single(),
      app ? Promise.resolve() : admin.from("app_settings").insert({ owner_id: profile.id }).select("*").single(),
    ]);
    const [freshPrefs, freshApp] = await Promise.all([
      prefs ? Promise.resolve(prefs) : admin.from("notification_preferences").select("*").eq("owner_id", profile.id).single(),
      app ? Promise.resolve(app) : admin.from("app_settings").select("*").eq("owner_id", profile.id).single(),
    ]);
    prefs = freshPrefs.data || prefs;
    app = freshApp.data || app;
  }
  const logs = logsResult.data || [];

  return (
    <div className="section-stack">
      <div className="page-header">
        <div>
          <p className="page-kicker">Preferences</p>
          <h1>Settings</h1>
          <p>Manage account details, notification rules, and application defaults.</p>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-7">
          <div className="card mb-3">
            <div className="card-header">Account</div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Account email</span><span className="detail-value">{profile.email}</span></div>
              <div className="detail-row"><span className="detail-label">Profile name</span><span className="detail-value">{profile.full_name || "Owner"}</span></div>
              <div className="detail-row"><span className="detail-label">Access level</span><span className="detail-value"><span className="status-badge status-active">Authorized owner</span></span></div>
              <p className="auth-note mt-3 mb-0">Password changes and account recovery are managed through Supabase Auth. Public registration is disabled.</p>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header">Notification and Application Preferences</div>
            <div className="card-body"><SettingsForm prefs={prefs} app={app} /></div>
          </div>

          <div className="card">
            <div className="card-header">Test Email</div>
            <div className="card-body">
              <p className="text-muted-custom mb-3">Send a test notification to confirm email delivery.</p>
              <TestEmailButton />
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card mb-3">
            <div className="card-header">Financial Defaults</div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Currency</span><span className="detail-value">PHP</span></div>
              <div className="detail-row"><span className="detail-label">Timezone</span><span className="detail-value">Asia/Manila</span></div>
              <div className="detail-row"><span className="detail-label">Default payment method</span><span className="detail-value">{app?.default_payment_method || "Cash"}</span></div>
              <div className="detail-row"><span className="detail-label">Default allocation</span><span className="detail-value">{String(app?.default_allocation_mode || "interest_first").replace("_", " ")}</span></div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">Notification History</div>
            <div className="card-body p-0">
              {logs.length === 0 ? (
                <div className="empty-state"><div className="empty-state-title">No notifications yet</div><p>Logs will appear after reminders or test emails are sent.</p></div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-stack mb-0">
                    <thead><tr><th>Time</th><th>Type</th><th>Status</th></tr></thead>
                    <tbody>
                      {logs.map((log: any) => (
                        <tr key={log.id}>
                          <td data-label="Time">{formatDateTime(log.created_at)}</td>
                          <td data-label="Type"><div className="table-title">{log.type}</div><div className="table-sub">{log.subject}</div></td>
                          <td data-label="Status"><span className={`status-badge ${log.status === "sent" ? "status-active" : log.status === "failed" ? "status-overdue" : "status-archived"}`}>{log.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
