import { NextRequest, NextResponse } from "next/server";
import {
  FILM_CACHE_HOURS,
  FILM_REGION,
  FILM_SEARCH_LIMIT,
  FILM_SPARE_SEARCHES,
  FILM_TOP_LIMIT,
  FILM_TOP_MAX,
  filmPlan,
  mergeFilmResults,
  rankFilmTop,
  readFilmCache,
  writeFilmCache,
} from "@/lib/film-top";
import { countSearch, quotaResetsAt, searchBudget } from "@/lib/keyword-cache";
import { classifyVideos } from "@/lib/video-kind";
import { getChannels, quotaState, searchVideosDetailed, ytConfigured, type YtError, type YtVideo } from "@/lib/youtube";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * The five biggest videos about one film.
 *
 * The film is searched once, in relevance order, for his own region. Only when that pool
 * cannot fill the answer does it pay for the Arabic spelling, and only when the pool came
 * back foreign-heavy does it pay for a second order: three searches at most, one normally.
 * Each search costs 100 quota units, so the remaining budget is read first and the extras
 * are skipped when it runs low; the whole answer is cached for a week, shared by everyone,
 * and served even when the quota is gone. The results are merged, a video found twice is kept once,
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
  let failure: YtError | null = null;
  let searchesToday: number | undefined;
  let dailyLimit: number | undefined;

  // One search is the normal case. A second spelling or a second order is only paid for when
  // the pool that came back is too thin to fill the answer, because a search costs 100 of the
  // 10,000 daily units and spending four on every film is what emptied the quota.
  const budget = await searchBudget();
  if (budget) {
    searchesToday = budget.today;
    dailyLimit = budget.limit;
  }
  const remaining = budget ? budget.limit - budget.today : Number.POSITIVE_INFINITY;
  if (remaining <= 0) {
    // The day's quota is gone, which is not the same thing as the search failing.
    return NextResponse.json(
      {
        configured: true,
        error: { code: "quota", message: "daily_quota_used" },
        quota: {
          exhausted: true,
          resetsAt: budget?.resetsAt ?? quotaResetsAt(),
          searchesToday: budget?.today,
          dailyLimit: budget?.limit,
        },
      },
      { status: 429 },
    );
  }
  const maxSearches = remaining >= FILM_SPARE_SEARCHES ? FILM_SEARCH_LIMIT : 1;
  const tried: Array<{ query: string; order: "relevance" | "viewCount" }> = [];

  const runSearch = async (query: string, order: "relevance" | "viewCount") => {
    const counter = await countSearch();
    if (counter) {
      searchesToday = counter.today;
      dailyLimit = counter.limit;
      if (counter.blocked) return { ok: false as const, blocked: true };
    }
    // No date window: "the biggest videos about this film" means all of them, not last year.
    // Ranked for his own region: without a region code the pool is whatever the server's IP
    // ranks, and a datacenter IP ranks a film name as a wall of foreign trailers.
    const { videos, error: searchError } = await searchVideosDetailed(query, {
      days: 3650,
      order,
      max: FILM_TOP_MAX,
      revalidate: 21600,
      region: FILM_REGION,
    });
    if (searchError) {
      failure = searchError;
      return { ok: false as const, blocked: false };
    }
    tried.push({ query, order });
    groups.push(videos);
    return { ok: true as const, blocked: false };
  };

  const evaluate = () => {
    const mergedNow = mergeFilmResults(groups, tried.map((entry) => entry.query));
    const ranked = rankFilmTop(mergedNow.videos, plan, {
      considered: mergedNow.considered,
      unique: mergedNow.unique,
      channels: [],
      foundBy: mergedNow.foundBy,
    });
    // `other` is every matched result in another language: the pool is "other-heavy" when
    // most of what came back is not in the language he searched in.
    return { matched: ranked.matched, unique: ranked.unique, other: ranked.other.total };
  };

  const stopForQuota = () =>
    NextResponse.json(
      {
        configured: true,
        error: failure?.code === "quota" ? { code: "quota", message: "daily_quota_used" } : failure,
        quota: {
          exhausted: true,
          resetsAt: quotaState().resetsAt ?? quotaResetsAt(),
          searchesToday,
          dailyLimit,
        },
      },
      { status: failure?.code === "quota" ? 429 : 502 },
    );

  const first = await runSearch(plan.queries[0], "relevance");
  if (!first.ok && groups.length === 0) return stopForQuota();

  let state = evaluate();
  // Enough to fill the answer: stop paying for searches.
  if (state.matched < FILM_TOP_LIMIT && tried.length < maxSearches && plan.queries[1]) {
    // The Arabic spelling is what finds the channels that never write the Latin name.
    const second = await runSearch(plan.queries[1], "relevance");
    if (second.ok) state = evaluate();
    else if (second.blocked) return stopForQuota();
  }
  // Still thin and the pool came back heavy with other languages: the biggest videos are in
  // the other order.
  if (
    state.matched < FILM_TOP_LIMIT &&
    tried.length < maxSearches &&
    state.unique > 0 &&
    state.other / state.unique > 0.5
  ) {
    const third = await runSearch(tried[0].query, "viewCount");
    if (third.ok) state = evaluate();
  }

  const merged = mergeFilmResults(groups, tried.map((entry) => entry.query));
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
    foundBy: merged.foundBy,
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
