import { NextResponse } from "next/server";
import { getArchive } from "@/lib/archive-server";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * His own uploads, reduced to film names, so the keyword page can badge every result
 * with "عندك" or "جديد" without a second round trip per row.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const archive = await getArchive();
  return NextResponse.json(archive, { headers: { "cache-control": "no-store" } });
}
