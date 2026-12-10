import { NextRequest, NextResponse } from "next/server";
import { scoreVideoSeo, videoToSeoInput } from "@/lib/vidiq";
import { getVideos, ytConfigured } from "@/lib/youtube";
import { currentSession, unauthorized } from "@/lib/access";

/** Accepts a bare id, a watch URL, a youtu.be link or a /shorts/ URL. */
function extractVideoId(raw: string): string | null {
  const text = raw.trim();
  if (/^[\w-]{4,64}$/.test(text)) return text;
  const patterns = [
    /[?&]v=([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /\/shorts\/([\w-]{11})/,
    /\/embed\/([\w-]{11})/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return null;
}

export async function GET(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const raw = req.nextUrl.searchParams.get("id") || req.nextUrl.searchParams.get("url") || "";
  const id = extractVideoId(raw);
  if (!id) {
    return NextResponse.json({ configured: true, found: false, error: "bad_id" }, { status: 400 });
  }
  const [video] = await getVideos([id], 3600);
  if (!video) {
    return NextResponse.json({ configured: true, found: false });
  }
  return NextResponse.json({
    configured: true,
    found: true,
    video,
    seo: scoreVideoSeo(videoToSeoInput(video)),
  });
}
