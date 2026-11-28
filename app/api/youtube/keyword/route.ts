import { NextRequest, NextResponse } from "next/server";
import { analyzeKeyword } from "@/lib/vidiq";
import { getChannels, searchVideos, ytConfigured } from "@/lib/youtube";

export async function GET(req: NextRequest) {
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ configured: true, error: "empty_query" }, { status: 400 });
  }
  const videos = await searchVideos(q, { days: 180, order: "relevance", max: 25, revalidate: 3600 });
  const channelIds = [...new Set(videos.map((v) => v.channelId).filter(Boolean))];
  const channels = await getChannels(channelIds, 86400);
  return NextResponse.json({ configured: true, analysis: analyzeKeyword(q, videos, channels) });
}
