import { NextResponse } from "next/server";
import { runNotifications } from "@/lib/notifications";
import { postDueInterestForOwner } from "@/lib/data/debts";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaDateString } from "@/lib/dates";

export async function GET(request: Request) {
  const auth = request.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const headerSecret = request.headers.get("x-cron-secret");
  const ok = (cronSecret && auth === `Bearer ${cronSecret}`) || (cronSecret && headerSecret === cronSecret);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const today = manilaDateString();
    const { data: owners, error } = await admin.from("profiles").select("id").eq("is_owner", true);
    if (error) throw error;

    const posting = [] as any[];
    for (const owner of owners || []) {
      posting.push({ ownerId: owner.id, ...(await postDueInterestForOwner(owner.id, today)) });
    }

    const result = await runNotifications();
    return NextResponse.json({ ...result, interestPosting: { today, posting } });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Cron run failed" }, { status: 500 });
  }
}
