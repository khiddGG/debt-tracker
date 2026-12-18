import { NextResponse } from "next/server";
import { runNotifications } from "@/lib/notifications";

export async function GET(request: Request) {
  const auth = request.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const headerSecret = request.headers.get("x-cron-secret");
  const ok = (cronSecret && auth === `Bearer ${cronSecret}`) || (cronSecret && headerSecret === cronSecret);
  if (!ok) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runNotifications();
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Notification run failed" }, { status: 500 });
  }
}
