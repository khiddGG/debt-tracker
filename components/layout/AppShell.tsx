"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { APP_NAME, CURRENCY, TIMEZONE } from "@/lib/constants";

const icons = {
  dashboard: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="2.5" y="2.5" width="6" height="6" rx="1.25"/><rect x="11.5" y="2.5" width="6" height="6" rx="1.25"/><rect x="2.5" y="11.5" width="6" height="6" rx="1.25"/><rect x="11.5" y="11.5" width="6" height="6" rx="1.25"/></svg>),
  debts: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 5.5h12M4 10h12M4 14.5h7"/><path d="M3 4.5h14v11H3z" rx="1.5"/></svg>),
  transactions: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 7h12M13 4l3 3-3 3M16 13H4M7 10l-3 3 3 3"/></svg>),
  calendar: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="1.5"/><path d="M3 8h14M7 2.5v3M13 2.5v3"/></svg>),
  income: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 15V5M6.5 8.5 10 5l3.5 3.5"/><path d="M4 16.5h12"/></svg>),
  expenses: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 5v10M6.5 11.5 10 15l3.5-3.5"/><path d="M4 3.5h12"/></svg>),
  budgets: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 15.5V9M10 15.5V4.5M16 15.5v-7"/></svg>),
  savings: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3.5 9.5c0-2.5 2.2-4.5 5-4.5h2c.8 0 1.6.2 2.2.6L15 4v2.5h1.5v3H15c-.4 1-1.1 1.8-2 2.3V15h-2.5v-2H9v2H6.5v-3.2c-1.8-.7-3-2.3-3-4.3Z"/><path d="M13 9h.01"/></svg>),
  reports: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 3.5h7l3 3v10H5z"/><path d="M12 3.5V7h3M7.5 10.5h5M7.5 13.5h5"/></svg>),
  settings: (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M16 10a6 6 0 0 0-.1-1l1.6-1.2-1.2-2.1-1.8.7a6 6 0 0 0-1.7-1l-.3-1.9H9.5l-.3 1.9a6 6 0 0 0-1.7 1l-1.8-.7-1.2 2.1L6.1 9a6 6 0 0 0 0 2l-1.6 1.2 1.2 2.1 1.8-.7a6 6 0 0 0 1.7 1l.3 1.9h2.9l.3-1.9a6 6 0 0 0 1.7-1l1.8.7 1.2-2.1L15.9 11c.1-.3.1-.7.1-1Z"/></svg>),
};

const navGroups = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: icons.dashboard },
      { href: "/debts", label: "Debts", icon: icons.debts },
      { href: "/transactions", label: "Transactions", icon: icons.transactions },
      { href: "/calendar", label: "Payment Calendar", icon: icons.calendar },
    ],
  },
  {
    label: "Planning",
    items: [
      { href: "/income", label: "Income", icon: icons.income },
      { href: "/expenses", label: "Expenses", icon: icons.expenses },
      { href: "/budgets", label: "Budget Planner", icon: icons.budgets },
      { href: "/savings", label: "Savings", icon: icons.savings },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/reports", label: "Reports", icon: icons.reports },
      { href: "/settings", label: "Settings", icon: icons.settings },
    ],
  },
];

const nav = navGroups.flatMap((group) => group.items);

export function AppShell({ children, email, fullName }: { children: React.ReactNode; email?: string | null; fullName?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
    } finally {
      setSigningOut(false);
    }
  }

  const activeItem = nav.find((item) => pathname === item.href || pathname.startsWith(item.href + "/"));

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <button type="button" className={`mobile-nav-overlay ${open ? "open" : ""}`} aria-label="Close navigation" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} />
      <aside id="app-sidebar" className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">DebtTracker</div>
          <p className="brand-title">{APP_NAME}</p>
          <p className="brand-sub">Private financial workspace</p>
        </div>
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="nav-section-label">{group.label}</div>
            <nav aria-label={`${group.label} navigation`}>
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const pending = pendingHref === item.href && !active;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    aria-current={active ? "page" : undefined}
                    className={`nav-link ${active ? "active" : ""} ${pending ? "pending" : ""}`}
                    onClick={() => {
                      setOpen(false);
                      if (!active) setPendingHref(item.href);
                    }}
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span className="nav-label">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
        <div className="sidebar-footer">
          <div className="sidebar-account-label">Account</div>
          <div className="sidebar-account-email">{email || fullName || "Owner"}</div>
          <button type="button" className="btn btn-outline-secondary btn-sm sidebar-signout" onClick={signOut} disabled={signingOut}>
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="mobile-nav-toggle" aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen((value) => !value)}>{open ? "Close" : "Menu"}</button>
            <div>
              <div className="topbar-eyebrow">Personal finance workspace</div>
              <p className="topbar-title">{activeItem?.label || "Dashboard"}</p>
              <p className="topbar-sub">{TIMEZONE} | {CURRENCY}</p>
            </div>
          </div>
          <div className="topbar-context">
            <strong>{fullName || "Owner"}</strong>
            Signed in as {email || "owner account"}
          </div>
        </header>
        <main id="main-content" className="page-content" tabIndex={-1} aria-busy={Boolean(pendingHref)}>{children}</main>
      </div>
    </div>
  );
}
