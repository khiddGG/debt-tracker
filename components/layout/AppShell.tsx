"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { APP_NAME, CURRENCY, TIMEZONE } from "@/lib/constants";

const navGroups = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/debts", label: "Debts" },
      { href: "/transactions", label: "Transactions" },
      { href: "/calendar", label: "Payment Calendar" },
    ],
  },
  {
    label: "Planning",
    items: [
      { href: "/income", label: "Income" },
      { href: "/expenses", label: "Expenses" },
      { href: "/budgets", label: "Budget Planner" },
      { href: "/savings", label: "Savings" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/reports", label: "Reports" },
      { href: "/settings", label: "Settings" },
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
          <p className="brand-title">{APP_NAME}</p>
          <p className="brand-sub">Private owner workspace</p>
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
                    {item.label}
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
              <p className="topbar-title">{activeItem?.label || "Dashboard"}</p>
              <p className="topbar-sub">{TIMEZONE} | {CURRENCY}</p>
            </div>
          </div>
          <div className="topbar-context">
            <strong>{fullName || "Owner"}</strong>
            Authorized access only
          </div>
        </header>
        <main id="main-content" className="page-content" tabIndex={-1} aria-busy={Boolean(pendingHref)}>{children}</main>
      </div>
    </div>
  );
}
