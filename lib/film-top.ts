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
 * Every result is matched, whatever its script. The old version matched only inside the
 * Arabic subset of the pool, so an English query ("The Gorge 2025 recap") could never
 * return an English video: YouTube's English answers were counted as "foreign" and thrown
 * away. Now the query's language decides which list opens first, and the rest is kept:
 * an Arabic title in a Latin search goes to its own block ("نتايج الاسم العربي"), any
 * other script sits behind one toggle, and nothing is deleted.
 *
 * The survivors are split into long-form and Shorts with the same type source the rest of
 * the keyword page uses (YouTube's own /shorts routing, then the length rule), and each
 * list is cut to its own top five by views, highest first.
 *
 * The answer is cached for a week, in memory and in KV, because each search costs 100 of
 * the 10,000 daily quota units.
 */

import { createHash } from "node:crypto";
import { filmQueryPlan, matchFilm, type FilmField, type FilmQueryPlan } from "./film-match";
import { kvCommand } from "./keyword-cache";
import { queryLang, resultScript, type QueryLang, type ResultScript } from "./query-lang";
import { ageDays, hashtagsOf, viewsPerDay, type KeywordVideo } from "./vidiq";
import type { YtChannel, YtVideo } from "./youtube";

export const FILM_TOP_LIMIT = 5;
export const FILM_TOP_MAX = 50;
/** His query plus one Arabic spelling: each search costs 100 quota units. */
export const FILM_QUERY_LIMIT = 2;
/**
 * The two orders return different pools: relevance order surfaces the Arabic channels that
 * title a video after its recap and never write the film's name, view-count order surfaces
 * the biggest videos on the site. The first search is always relevance; the second order is
 * only paid for when the pool came back heavy with other languages and the answer is thin.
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
/**
 * Bumped when the answer changes shape, so a cached copy cannot render half-empty. Version 5
 * is the one where every result is matched whatever its script and the language blocks exist.
 */
const FILM_CACHE_VERSION = 5;
const TTL_MS = FILM_CACHE_HOURS * 3600_000;

/**
 * A film result, in the shape the keyword page's result card already renders, plus the
 * field that carried the film's name, the script its title is written in and the query that
 * found it, so a row can say why it is here and where it came from.
 */
export type FilmTopRow = KeywordVideo & {
  ageDays: number;
  matched: FilmField;
  /** The script of the title: what decides which list the row belongs to. */
  script: ResultScript;
  /** The query that returned this video first, in the order the lookup ran them. */
  foundBy: string;
};

/** One group of rows, long-form and Shorts apart, with the number it holds before the cut. */
export interface FilmTopBlock {
  long: FilmTopRow[];
  short: FilmTopRow[];
  /** Every row in the block, before the top-five cut. */
  total: number;
}

export interface FilmTopResult {
  query: string;
  /** The language he typed the query in. The main lists follow it. */
  lang: QueryLang;
  /** Every query sent to YouTube, in order: his own first. */
  queries: string[];
  /** Every spelling a result was allowed to match on. */
  names: string[];
  /** The main lists: results written in the query's language, whatever found them. */
  long: FilmTopRow[];
  short: FilmTopRow[];
  /** Arabic-titled results of a Latin search: shown apart, collapsed, never mixed in. */
  arabicName: FilmTopBlock;
  /** Every matched result in another language: one visible toggle, nothing deleted. */
  other: FilmTopBlock;
  /** Results YouTube returned across all the queries, duplicates included. */
  considered: number;
  /** How many distinct videos that is. */
  unique: number;
  /** Videos whose title, description or tags name the film, in every language. */
  matched: number;
  /** Which field carried the name. A video counts once, in the first field that had it. */
  matchedBy: Record<FilmField, number>;
  /** Results in the query's language that name the film nowhere. */
  withoutName: number;
  kindSource: "youtube" | "duration";
  savedAt: string;
}

const EMPTY_BLOCK = (): FilmTopBlock => ({ long: [], short: [], total: 0 });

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
 * `foundBy` remembers the first query that returned each video, which is how a row can say
 * whether it came from his own search or from the Arabic-name expansion.
 */
export function mergeFilmResults(
  groups: YtVideo[][],
  queries: string[] = [],
): {
  videos: YtVideo[];
  considered: number;
  unique: number;
  foundBy: Map<string, string>;
} {
  const byId = new Map<string, YtVideo>();
  const foundBy = new Map<string, string>();
  let considered = 0;
  groups.forEach((group, index) => {
    const query = queries[index] ?? "";
    considered += group.length;
    for (const video of group) {
      if (!video.id) continue;
      const seen = byId.get(video.id);
      if (!seen || fullness(video) > fullness(seen)) byId.set(video.id, video);
      if (query && !foundBy.has(video.id)) foundBy.set(video.id, query);
    }
  });
  const videos = [...byId.values()];
  return { videos, considered, unique: videos.length, foundBy };
}

/**
 * Match every result, then split the survivors into the lists the screen shows.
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
    /** The query that returned each video, from mergeFilmResults. */
    foundBy?: Map<string, string>;
    now?: number;
  } = {},
): FilmTopResult {
  const now = opts.now ?? Date.now();
  const considered = opts.considered ?? videos.length;
  const unique = opts.unique ?? videos.length;
  const subsById = new Map((opts.channels ?? []).map((channel) => [channel.id, channel.subscribers]));
  const kinds = opts.kinds;
  const lang = queryLang(plan.query);

  // Every result is matched, in every script. The language only decides which list a row
  // lands in, never whether it is looked at: an English query must be able to return the
  // English videos YouTube actually ranked for it.
  const matchedBy: Record<FilmField, number> = { title: 0, description: 0, tags: 0 };
  const matched: Array<{ video: YtVideo; field: FilmField }> = [];
  for (const video of videos) {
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
    script: resultScript(video.title),
    foundBy: opts.foundBy?.get(video.id) || plan.queries[0],
    matched: field,
    viewsPerDay: Math.round(viewsPerDay(video, now)),
    subs: subsById.get(video.channelId) ?? null,
    hashtags: hashtagsOf(video),
    topics: video.topics ?? [],
    ageDays: Math.round(ageDays(video.publishedAt, now)),
  }));

  const byViews = (a: FilmTopRow, b: FilmTopRow) => b.views - a.views;
  const block = (group: FilmTopRow[]): FilmTopBlock => {
    const longs = group.filter((row) => row.kind !== "short").sort(byViews);
    const shorts = group.filter((row) => row.kind === "short").sort(byViews);
    return { long: longs.slice(0, FILM_TOP_LIMIT), short: shorts.slice(0, FILM_TOP_LIMIT), total: group.length };
  };

  // Where each row goes. His query's language is the main list; an Arabic title in a Latin
  // search is the Arabic-name expansion's own block; every other script is one toggle away.
  const main: FilmTopRow[] = [];
  const arabicName: FilmTopRow[] = [];
  const other: FilmTopRow[] = [];
  for (const row of rows) {
    if (lang === "none" || row.script === lang) main.push(row);
    else if (lang === "latin" && row.script === "ar") arabicName.push(row);
    else other.push(row);
  }

  const mainBlock = block(main);
  return {
    query: plan.query,
    lang,
    queries: plan.queries,
    names: plan.names,
    long: mainBlock.long,
    short: mainBlock.short,
    arabicName: arabicName.length ? block(arabicName) : EMPTY_BLOCK(),
    other: other.length ? block(other) : EMPTY_BLOCK(),
    considered,
    unique,
    matched: rows.length,
    matchedBy,
    withoutName:
      (lang === "none" ? videos.length : videos.filter((video) => resultScript(video.title) === lang).length) -
      main.length,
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

/** A cached answer is only usable when it has the shape this version renders. */
function isCurrent(value: FilmTopResult | null): value is FilmTopResult {
  return Boolean(
    value &&
      Array.isArray(value.long) &&
      Array.isArray(value.short) &&
      Array.isArray(value.queries) &&
      Array.isArray(value.names) &&
      value.matchedBy &&
      value.lang &&
      value.arabicName &&
      value.other,
  );
}

export async function readFilmCache(query: string): Promise<{ value: FilmTopResult; source: "memory" | "kv" } | null> {
  const key = filmCacheKey(query);
  const local = memory.get(key);
  if (local && Date.now() - local.at < TTL_MS) {
    if (isCurrent(local.value)) return { value: local.value, source: "memory" };
    memory.delete(key);
  }
  if (local) memory.delete(key);
  const raw = await kvCommand<string>(["GET", key]);
  if (typeof raw !== "string" || !raw) return null;
  try {
    const value = JSON.parse(raw) as FilmTopResult;
    if (!isCurrent(value)) return null;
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
