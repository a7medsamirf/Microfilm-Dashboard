import { NextRequest, NextResponse } from "next/server";
import { getVideoMetadata } from "@/lib/youtube-metadata";
import { parseVideoId } from "@/lib/video-meta";
import { currentSession, unauthorized } from "@/lib/access";

/** GET /api/youtube/metadata?id=<link or id> — every API field for one video. */
export async function GET(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const raw = req.nextUrl.searchParams.get("id") || req.nextUrl.searchParams.get("url") || "";
  const id = parseVideoId(raw);
  const payload = await getVideoMetadata(id);
  const status = payload.error === "bad_id" ? 400 : payload.error === "not_found" ? 404 : 200;
  return NextResponse.json(payload, { status });
}
