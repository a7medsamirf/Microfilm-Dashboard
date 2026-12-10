import { NextRequest, NextResponse } from "next/server";
import {
  FILM_CACHE_HOURS,
  FILM_TOP_MAX,
  filmPlan,
  mergeFilmResults,
  rankFilmTop,
  readFilmCache,
  writeFilmCache,
} from "@/lib/film-top";
import { countSearch } from "@/lib/keyword-cache";
import { classifyVideos } from "@/lib/video-kind";
import { getChannels, quotaState, searchVideosDetailed, ytConfigured, type YtError, type YtVideo } from "@/lib/youtube";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * The five biggest videos about one film.
 *
 * The film is searched once per spelling (his own query first, then its Arabic spellings,
 * up to FILM_QUERY_LIMIT searches), every answer ordered by view count. Each search costs
 * 100 quota units, so a query is only run while the daily budget allows it, and the whole
 * answer is cached for a day. The results are merged, a video found twice is kept once,
 * and each one is matched on its title, its description and its tags. The survivors are
 * split into long-form and Shorts and cut to five each, highest views first.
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
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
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

  const plan = filmPlan(q);
  const groups: YtVideo[][] = [];
  let error: YtError | null = null;
  let searchesToday: number | undefined;
  let dailyLimit: number | undefined;

  for (const query of plan.queries) {
    // Each search is 100 units: ask the budget before spending one, and stop the extra
    // spellings when it says no. The first query is the one he asked for, so its failure
    // is reported; a spelling that fails after an answer already came back is skipped.
    const counter = await countSearch();
    if (counter) {
      searchesToday = counter.today;
      dailyLimit = counter.limit;
      if (counter.blocked) {
        if (groups.length === 0) {
          return NextResponse.json(
            {
              configured: true,
              error: { code: "budget", message: `daily search limit ${counter.limit} reached` },
              quota: { exhausted: false, resetsAt: null, searchesToday: counter.today, dailyLimit: counter.limit },
            },
            { status: 429 },
          );
        }
        break;
      }
    }

    // No date window: "the biggest videos about this film" means all of them, not the last year.
    const { videos, error: failure } = await searchVideosDetailed(query, {
      days: 3650,
      order: "viewCount",
      max: FILM_TOP_MAX,
      revalidate: 21600,
    });
    if (failure) {
      error = failure;
      if (groups.length === 0) {
        return NextResponse.json(
          {
            configured: true,
            error: failure,
            quota: { ...quotaState(), searchesToday, dailyLimit },
          },
          { status: 502 },
        );
      }
      break;
    }
    groups.push(videos);
  }

  const merged = mergeFilmResults(groups);
  const channelIds = [...new Set(merged.videos.map((video) => video.channelId).filter(Boolean))];
  const channels = await getChannels(channelIds, 86400).catch(() => []);
  const kinds = await classifyVideos(merged.videos.map((video) => video.id)).catch(
    () => new Map<string, "short" | "long">(),
  );
  const result = rankFilmTop(merged.videos, plan, {
    considered: merged.considered,
    unique: merged.unique,
    channels,
    kinds,
  });
  await writeFilmCache(q, result);

  return NextResponse.json({
    configured: true,
    result,
    cached: false,
    cache: "youtube",
    savedAt: result.savedAt,
    ttlHours: FILM_CACHE_HOURS,
    quota: { exhausted: false, resetsAt: null, searchesToday, dailyLimit },
  });
}
