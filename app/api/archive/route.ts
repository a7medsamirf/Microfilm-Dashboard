import { NextResponse } from "next/server";
import { getArchive } from "@/lib/archive-server";

/**
 * His own uploads, reduced to film names, so the keyword page can badge every result
 * with "عندك" or "جديد" without a second round trip per row.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const archive = await getArchive();
  return NextResponse.json(archive, { headers: { "cache-control": "no-store" } });
}
