import { NextRequest, NextResponse } from "next/server";
import {
  analyzeKeyword,
  analyzeOwnUploads,
  type KeywordAnalysis,
  type OwnKeywordMatch,
} from "@/lib/vidiq";
import { inQueryLang } from "@/lib/query-lang";
import { filmKeys } from "@/lib/archive";
import { FILM_REGION } from "@/lib/film-top";
import { searchScore } from "@/lib/search-score";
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

/**
 * How far back a keyword search looks.
 *
 * Six months is the right window for "what is working now": the score reads views per hour
 * since publish, and a video from two years ago makes that number meaningless. A query that
 * names a film is a different question. The recaps of a 2024 film were published in 2024, so
 * a six-month window returns only the clip channels that re-uploaded something last week,
 * and he ends up comparing himself to the wrong channels. When the query carries a film name
 * or a year, the window opens to cover the film's whole life instead.
 */
const DEFAULT_WINDOW_DAYS = 180;
const FILM_WINDOW_DAYS = 3650;

export function windowDaysFor(q: string): number {
  const year = Number((q.match(/(?:19|20)\d{2}/) ?? [])[0]);
  if (Number.isFinite(year) && year >= 1950 && year <= 2035) {
    const since = Math.ceil((Date.now() - Date.UTC(year, 0, 1)) / 86400_000) + 365;
    return Math.max(DEFAULT_WINDOW_DAYS, Math.min(FILM_WINDOW_DAYS, since));
  }
  if (filmKeys(q).length > 0) return FILM_WINDOW_DAYS;
  return DEFAULT_WINDOW_DAYS;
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
    days: windowDaysFor(q),
    order: "relevance",
    max: 25,
    revalidate: CACHE_TTL_SECONDS,
    /* Ranked for his own market. Without a region the pool is whatever the server's IP
       ranks, and a datacenter abroad answers an Arabic search with English videos. */
    region: FILM_REGION,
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
  // Nothing is dropped for its language any more: the search he typed decides which
  // results the screen opens on, and the rest stay one click away. Every result is
  // analysed, so the numbers and the score can be read for either view.
  const kinds = await classifyVideos(videos.map((v) => v.id)).catch(() => new Map<string, "short" | "long">());
  const base = analyzeKeyword(q, videos, channels, kinds);
  const inLang = base.videos.filter((video) => inQueryLang(base.language.query, video.script));
  const analysis = {
    ...base,
    search: { primary: searchScore(inLang), all: searchScore(base.videos) },
  };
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
