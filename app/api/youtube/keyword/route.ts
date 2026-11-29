import { NextRequest, NextResponse } from "next/server";
import { analyzeKeyword, analyzeOwnUploads, type OwnKeywordMatch } from "@/lib/vidiq";
import {
  getChannelUploads,
  getChannels,
  quotaState,
  resolveChannelId,
  searchVideosDetailed,
  ytConfigured,
  type YtError,
} from "@/lib/youtube";

/**
 * One keyword analysis. search.list costs 100 quota units, so:
 * - the answer is cached per instance for 6 hours (and in the Next data cache),
 * - a failure is returned with Google's own reason instead of an empty result,
 * - when the quota is gone we fall back to his own uploads (uploads playlist, ~4 units).
 */
const CACHE_TTL_MS = 6 * 60 * 60_000;
const cache = new Map<string, { at: number; body: KeywordResponse }>();

interface KeywordResponse {
  configured: true;
  analysis?: ReturnType<typeof analyzeKeyword>;
  error?: YtError;
  own?: OwnKeywordMatch | null;
  quota?: { exhausted: boolean; resetsAt: string | null };
  cached?: boolean;
}

async function ownFallback(q: string): Promise<OwnKeywordMatch | null> {
  try {
    const channelId = await resolveChannelId();
    if (!channelId) return null;
    const uploads = await getChannelUploads(channelId, 60);
    if (!uploads.length) return null;
    return analyzeOwnUploads(q, uploads);
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ configured: true, error: { code: "http", message: "empty_query" } }, { status: 400 });
  }

  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json({ ...hit.body, cached: true });
  }

  const { videos, error } = await searchVideosDetailed(q, { days: 180, order: "relevance", max: 25, revalidate: 21600 });
  if (error) {
    const own = await ownFallback(q);
    return NextResponse.json(
      { configured: true, error, own, quota: quotaState() } satisfies KeywordResponse,
      { status: 502 },
    );
  }

  const channelIds = [...new Set(videos.map((v) => v.channelId).filter(Boolean))];
  const channels = await getChannels(channelIds, 86400);
  const body: KeywordResponse = { configured: true, analysis: analyzeKeyword(q, videos, channels) };
  cache.set(key, { at: Date.now(), body });
  return NextResponse.json(body);
}
