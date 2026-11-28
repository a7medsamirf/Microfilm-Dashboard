import { NextResponse } from "next/server";
import { getChannelStats, ytConfigured } from "@/lib/youtube";

export async function GET() {
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const stats = await getChannelStats(true);
  if (!stats) {
    return NextResponse.json({ configured: true, ok: false }, { status: 502 });
  }
  return NextResponse.json({ configured: true, ok: true, stats, at: new Date().toISOString() });
}
