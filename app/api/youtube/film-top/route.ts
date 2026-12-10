import { NextRequest, NextResponse } from "next/server";
import { FILM_CACHE_HOURS, FILM_TOP_MAX, rankFilmTop, readFilmCache, writeFilmCache } from "@/lib/film-top";
import { countSearch } from "@/lib/keyword-cache";
import { classifyVideos } from "@/lib/video-kind";
import { getChannels, quotaState, searchVideosDetailed, ytConfigured, type YtError } from "@/lib/youtube";

/**
 * The five biggest videos about one film.
 *
 * One search ordered by view count (100 quota units), then the results are filtered to the
 * Arabic ones whose title actually carries the film's name, split into long-form and Shorts
 * with the same type source the keyword page uses, and cut to five each.
 *
 * The answer is cached for a day, and the search counts against the same daily budget as
 * the keyword page, so a burst cannot burn the quota.
 */
export const dynamic = "force-dynamic";

export interface FilmTopResponse {
  configured: true;
  result?: Awaited<ReturnType<typeof rankFilmTop>>;
  error?: YtError;
  cached?: boolean;
  cache?: "memory" | "kv" | "youtube";
  savedAt?: string;
  ttlHours?: number;
  quota?: { exhausted: boolean; resetsAt: string | null; searchesToday?: number; dailyLimit?: number };
}

export async function GET(req: NextRequest) {
  if (!ytConfigured()) return NextResponse.json({ configured: false });
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ configured: true, error: { code: "http", message: "empty_query" } }, { status: 400 });
  }

  const hit = await readFilmCache(q);
  if (hit) {
    return NextResponse.json({
      configured: true,
      result: hit.value,
      cached: true,
      cache: hit.source,
      savedAt: hit.value.savedAt,
      ttlHours: FILM_CACHE_HOURS,
    });
  }

  const counter = await countSearch();
  if (counter?.blocked) {
    return NextResponse.json(
      {
        configured: true,
        error: { code: "budget", message: `daily search limit ${counter.limit} reached` },
        quota: { exhausted: false, resetsAt: null, searchesToday: counter.today, dailyLimit: counter.limit },
      },
      { status: 429 },
    );
  }

  // No date window: "the biggest videos about this film" means all of them, not the last year.
  const { videos, error } = await searchVideosDetailed(q, {
    days: 3650,
    order: "viewCount",
    max: FILM_TOP_MAX,
    revalidate: 21600,
  });
  if (error) {
    return NextResponse.json(
      {
        configured: true,
        error,
        quota: { ...quotaState(), searchesToday: counter?.today, dailyLimit: counter?.limit },
      },
      { status: 502 },
    );
  }

  const channelIds = [...new Set(videos.map((video) => video.channelId).filter(Boolean))];
  const channels = await getChannels(channelIds, 86400).catch(() => []);
  const kinds = await classifyVideos(videos.map((video) => video.id)).catch(() => new Map<string, "short" | "long">());
  const result = rankFilmTop(videos, q, channels, kinds);
  await writeFilmCache(q, result);

  return NextResponse.json({
    configured: true,
    result,
    cached: false,
    cache: "youtube",
    savedAt: result.savedAt,
    ttlHours: FILM_CACHE_HOURS,
    quota: { exhausted: false, resetsAt: null, searchesToday: counter?.today, dailyLimit: counter?.limit },
  });
}
