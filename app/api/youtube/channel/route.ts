import { NextResponse } from "next/server";
import { getChannelStats, ytConfigured } from "@/lib/youtube";
import { currentSession, unauthorized } from "@/lib/access";

export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const stats = await getChannelStats(true);
  if (!stats) {
    return NextResponse.json({ configured: true, ok: false }, { status: 502 });
  }
  return NextResponse.json({ configured: true, ok: true, stats, at: new Date().toISOString() });
}
