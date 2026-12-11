/**
 * "The five biggest videos about this film", for the keyword page's film mode.
 *
 * A film is searched more than once. His own query runs first, unchanged, and then the
 * film's Arabic spellings run in the same sentence ("ملخص فيلم Resident Evil 2026" and
 * "ملخص فيلم ريزيدنت ايفل 2026"): Arabic channels write the name in Arabic, so a single
 * Latin search never asks for their titles at all. The answers are merged, a video found
 * twice is kept once, and every result is then matched on its title, its description and
 * its tags instead of the title alone.
 *
 * The survivors are split into long-form and Shorts with the same type source the rest of
 * the keyword page uses (YouTube's own /shorts routing, then the length rule), and each
 * list is cut to its own top five by views, highest first.
 *
 * The answer is cached for a day, in memory and in KV, because each search costs 100 of
 * the 10,000 daily quota units.
 */

import { createHash } from "node:crypto";
import { filmQueryPlan, matchFilm, type FilmField, type FilmQueryPlan } from "./film-match";
import { kvCommand } from "./keyword-cache";
import { ageDays, hashtagsOf, splitByTitleLanguage, viewsPerDay, type KeywordVideo } from "./vidiq";
import type { YtChannel, YtVideo } from "./youtube";

export const FILM_TOP_LIMIT = 5;
export const FILM_TOP_MAX = 50;
/** His query plus one Arabic spelling: each search costs 100 quota units. */
export const FILM_QUERY_LIMIT = 2;
/**
 * The two orders return different pools: relevance order surfaces the Arabic channels that
 * title a video after its recap and never write the film's name, view-count order surfaces
 * the biggest videos on the site. The first search is always relevance; the second order is
 * only paid for when the pool came back foreign-heavy and the answer is still thin.
 */
export const FILM_ORDERS = ["relevance", "viewCount"] as const;
/**
 * The most searches one uncached film may cost: his spelling, the Arabic spelling, and one
 * second order. A search costs 100 of the 10,000 daily quota units, and the answer is kept
 * for a week, so a film is normally paid for once.
 */
export const FILM_SEARCH_LIMIT = 3;
/** Below this many searches left, a film gets one search and no extras. */
export const FILM_SPARE_SEARCHES = 12;
/** The film's own region: results are ranked as they are on youtube.com there. */
export const FILM_REGION = "EG";
export const FILM_CACHE_HOURS = 168;
/** Bumped when the answer gains a field, so a cached copy cannot render half-empty. */
const FILM_CACHE_VERSION = 4;
const TTL_MS = FILM_CACHE_HOURS * 3600_000;

/**
 * A film result, in the shape the keyword page's result card already renders, plus the
 * field that carried the film's name so the row can say why it is here.
 */
export type FilmTopRow = KeywordVideo & { ageDays: number; matched: FilmField };

export interface FilmTopResult {
  query: string;
  /** Every query sent to YouTube, in order: his own first. */
  queries: string[];
  /** Every spelling a result was allowed to match on. */
  names: string[];
  long: FilmTopRow[];
  short: FilmTopRow[];
  /** Results YouTube returned across all the queries, duplicates included. */
  considered: number;
  /** How many distinct videos that is. */
  unique: number;
  /** Videos whose title, description or tags name the film. */
  matched: number;
  /** Which field carried the name. A video counts once, in the first field that had it. */
  matchedBy: Record<FilmField, number>;
  /** Arabic-titled results that name the film nowhere. */
  dropped: number;
  /** Results left out because the title is not Arabic: a French recap is no use here. */
  foreign: number;
  kindSource: "youtube" | "duration";
  savedAt: string;
}

/** How much a copy of the same video knows: tags and description are what the match reads. */
function fullness(video: YtVideo): number {
  return (
    (video.tags?.length ?? 0) +
    (video.description ? 1 : 0) +
    (video.durationSec > 0 ? 1 : 0) +
    (video.views > 0 ? 1 : 0)
  );
}

/**
 * The answers to every query as one list: a video that two queries both found is kept
 * once, in its fullest form, because the same video can come back with its tags missing.
 */
export function mergeFilmResults(groups: YtVideo[][]): { videos: YtVideo[]; considered: number; unique: number } {
  const byId = new Map<string, YtVideo>();
  let considered = 0;
  for (const group of groups) {
    considered += group.length;
    for (const video of group) {
      if (!video.id) continue;
      const seen = byId.get(video.id);
      if (!seen || fullness(video) > fullness(seen)) byId.set(video.id, video);
    }
  }
  const videos = [...byId.values()];
  return { videos, considered, unique: videos.length };
}

/**
 * Match, split into long-form and Shorts, sort by views, cut to five each.
 *
 * `kinds` is YouTube's own answer per video id; anything it did not answer for falls back
 * to the length rule, and the result says which rule produced the split.
 */
export function rankFilmTop(
  videos: YtVideo[],
  plan: FilmQueryPlan,
  opts: {
    considered?: number;
    unique?: number;
    channels?: YtChannel[];
    kinds?: Map<string, "short" | "long">;
    now?: number;
  } = {},
): FilmTopResult {
  const now = opts.now ?? Date.now();
  const considered = opts.considered ?? videos.length;
  const unique = opts.unique ?? videos.length;
  const subsById = new Map((opts.channels ?? []).map((channel) => [channel.id, channel.subscribers]));
  const kinds = opts.kinds;
  // His audience is Arabic, so a result that is not is left out before the film check.
  const { arabic, foreign } = splitByTitleLanguage(videos);

  const matchedBy: Record<FilmField, number> = { title: 0, description: 0, tags: 0 };
  const matched: Array<{ video: YtVideo; field: FilmField }> = [];
  for (const video of arabic) {
    const field = matchFilm({ title: video.title, description: video.description, tags: video.tags }, plan.names);
    if (!field) continue;
    matchedBy[field] += 1;
    matched.push({ video, field });
  }

  // One rule for the whole list: YouTube's own type when it answered for every video,
  // otherwise the length rule for all of them (a Short can run to 3 minutes).
  const fromYouTube = matched.length > 0 && matched.every(({ video }) => kinds?.has(video.id));
  const kindSource: "youtube" | "duration" = fromYouTube ? "youtube" : "duration";
  const kindOf = (video: YtVideo): "short" | "long" | null => {
    if (fromYouTube) return kinds?.get(video.id) ?? null;
    if (video.durationSec > 0) return video.durationSec <= 180 ? "short" : "long";
    return null;
  };

  const rows: FilmTopRow[] = matched.map(({ video, field }) => ({
    ...video,
    kind: kindOf(video),
    matched: field,
    viewsPerDay: Math.round(viewsPerDay(video, now)),
    subs: subsById.get(video.channelId) ?? null,
    hashtags: hashtagsOf(video),
    topics: video.topics ?? [],
    ageDays: Math.round(ageDays(video.publishedAt, now)),
  }));

  const byViews = (a: FilmTopRow, b: FilmTopRow) => b.views - a.views;
  const longs = rows.filter((row) => row.kind !== "short").sort(byViews);
  const shorts = rows.filter((row) => row.kind === "short").sort(byViews);

  return {
    query: plan.query,
    queries: plan.queries,
    names: plan.names,
    long: longs.slice(0, FILM_TOP_LIMIT),
    short: shorts.slice(0, FILM_TOP_LIMIT),
    considered,
    unique,
    matched: rows.length,
    matchedBy,
    dropped: arabic.length - rows.length,
    foreign: foreign.length,
    kindSource,
    savedAt: new Date().toISOString(),
  };
}

/** The queries and names one lookup uses. Exported so the route and the checks agree. */
export function filmPlan(query: string): FilmQueryPlan {
  return filmQueryPlan(query, FILM_QUERY_LIMIT);
}

/* ------------------------------------------------------------------ cache */

const memory = new Map<string, { at: number; value: FilmTopResult }>();

export function filmCacheKey(query: string): string {
  const hash = createHash("sha1").update(query.trim().toLowerCase()).digest("hex").slice(0, 24);
  // Keyed by region too: the answer is what youtube.com ranks there, so a copy produced for
  // another region is a different answer. The cache is shared by everyone using this app.
  return `film:v${FILM_CACHE_VERSION}:${FILM_REGION}:${hash}`;
}

export async function readFilmCache(query: string): Promise<{ value: FilmTopResult; source: "memory" | "kv" } | null> {
  const key = filmCacheKey(query);
  const local = memory.get(key);
  if (local && Date.now() - local.at < TTL_MS) return { value: local.value, source: "memory" };
  if (local) memory.delete(key);
  const raw = await kvCommand<string>(["GET", key]);
  if (typeof raw !== "string" || !raw) return null;
  try {
    const value = JSON.parse(raw) as FilmTopResult;
    if (!value || !Array.isArray(value.long) || !Array.isArray(value.short)) return null;
    if (!Array.isArray(value.queries) || !value.matchedBy) return null;
    memory.set(key, { at: Date.now(), value });
    return { value, source: "kv" };
  } catch {
    return null;
  }
}

export async function writeFilmCache(query: string, value: FilmTopResult): Promise<void> {
  const key = filmCacheKey(query);
  memory.set(key, { at: Date.now(), value });
  await kvCommand<string>(["SET", key, JSON.stringify(value), "EX", Math.round(TTL_MS / 1000)]);
}
