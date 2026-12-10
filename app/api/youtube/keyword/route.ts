import { NextRequest, NextResponse } from "next/server";
import {
  analyzeKeyword,
  analyzeOwnUploads,
  splitByTitleLanguage,
  type KeywordAnalysis,
  type OwnKeywordMatch,
} from "@/lib/vidiq";
import { classifyVideos } from "@/lib/video-kind";
import {
  ANALYSIS_VERSION,
  CACHE_HOURS,
  CACHE_TTL_SECONDS,
  cacheStatus,
  countSearch,
  readCache,
  writeCache,
} from "@/lib/keyword-cache";
import {
  getChannelUploads,
  getChannels,
  quotaState,
  resolveChannelId,
  searchVideosDetailed,
  ytConfigured,
  type YtError,
} from "@/lib/youtube";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * One keyword analysis.
 *
 * search.list costs 100 of the 10,000 daily quota units, so the answer is kept for
 * 24 hours in three layers (memory, then KV when configured, then YouTube). A repeat
 * search inside that window never touches the API. Failures come back with Google's
 * own reason, and when the quota is gone we fall back to his own uploads (~4 units).
 */

export interface KeywordResponse {
  configured: true;
  analysis?: KeywordAnalysis;
  error?: YtError;
  own?: OwnKeywordMatch | null;
  quota?: { exhausted: boolean; resetsAt: string | null; searchesToday?: number; dailyLimit?: number };
  cached?: boolean;
  cache?: "memory" | "kv" | "youtube";
  savedAt?: string;
  ttlHours?: number;
  persistent?: boolean;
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

function withStatus(partial: KeywordResponse): KeywordResponse {
  const status = cacheStatus();
  return { ttlHours: CACHE_HOURS, persistent: status.kv, ...partial };
}

export async function GET(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  if (!ytConfigured()) {
    return NextResponse.json({ configured: false });
  }
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ configured: true, error: { code: "http", message: "empty_query" } }, { status: 400 });
  }

  const hit = await readCache(q);
  if (hit) {
    return NextResponse.json(
      withStatus({
        configured: true,
        analysis: hit.payload.analysis,
        cached: true,
        cache: hit.source,
        savedAt: hit.payload.savedAt,
      }),
    );
  }

  const counter = await countSearch();
  if (counter?.blocked) {
    return NextResponse.json(
      withStatus({
        configured: true,
        error: { code: "budget", message: `daily search limit ${counter.limit} reached` },
        quota: { exhausted: false, resetsAt: null, searchesToday: counter.today, dailyLimit: counter.limit },
      }),
      { status: 429 },
    );
  }

  const { videos, error } = await searchVideosDetailed(q, {
    days: 180,
    order: "relevance",
    max: 25,
    revalidate: CACHE_TTL_SECONDS,
  });
  if (error) {
    const own = await ownFallback(q);
    return NextResponse.json(
      withStatus({
        configured: true,
        error,
        own,
        quota: { ...quotaState(), searchesToday: counter?.today, dailyLimit: counter?.limit },
      }),
      { status: 502 },
    );
  }

  const channelIds = [...new Set(videos.map((v) => v.channelId).filter(Boolean))];
  const channels = await getChannels(channelIds, 86400);
  const savedAt = new Date().toISOString();
  // He targets an Arabic audience, and YouTube's relevanceLanguage hint still lets a few
  // foreign videos through, so they are dropped before any number is computed.
  const { arabic, foreign } = splitByTitleLanguage(videos);
  // Short or long-form per result, straight from YouTube, so the page can split the two lists.
  const kinds = await classifyVideos(arabic.map((v) => v.id)).catch(() => new Map<string, "short" | "long">());
  const analysis = { ...analyzeKeyword(q, arabic, channels, kinds), skippedForeign: foreign.length };
  await writeCache(q, { v: ANALYSIS_VERSION, query: q, analysis, savedAt });

  return NextResponse.json(
    withStatus({
      configured: true,
      analysis,
      cached: false,
      cache: "youtube",
      savedAt,
      quota: { exhausted: false, resetsAt: null, searchesToday: counter?.today, dailyLimit: counter?.limit },
    }),
  );
}
