import { requireOwner } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireOwner();
  return <AppShell email={profile.email} fullName={profile.full_name}>{children}</AppShell>;
}
