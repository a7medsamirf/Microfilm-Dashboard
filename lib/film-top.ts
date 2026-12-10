/**
 * "The five biggest videos about this film", for the keyword page's film mode.
 *
 * One search ordered by view count, then the results are filtered to the ones that
 * actually name the film: a video that merely shares a word with the query is dropped.
 * The survivors are split into long-form and Shorts with the same type source the rest of
 * the keyword page uses (YouTube's own /shorts routing, then the length rule), and each
 * list is cut to its own top five by views.
 *
 * The answer is cached for a day, in memory and in KV, because a search costs 100 of the
 * 10,000 daily quota units.
 */

import { createHash } from "node:crypto";
import { filmKeys } from "./archive";
import { kvCommand } from "./keyword-cache";
import { ageDays, normArabic, splitByTitleLanguage } from "./vidiq";
import type { YtChannel, YtVideo } from "./youtube";

export const FILM_TOP_LIMIT = 5;
export const FILM_TOP_MAX = 50;
export const FILM_CACHE_HOURS = 24;
const TTL_MS = FILM_CACHE_HOURS * 3600_000;

export interface FilmTopRow {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  subscribers: number | null;
  views: number;
  publishedAt: string;
  ageDays: number;
  thumbnail: string;
  durationSec: number;
  kind: "short" | "long" | null;
}

export interface FilmTopResult {
  query: string;
  long: FilmTopRow[];
  short: FilmTopRow[];
  /** Videos YouTube returned for the search. */
  considered: number;
  /** Of those, the ones that name the film. */
  matched: number;
  /** Results left out because the title does not name the film. */
  dropped: number;
  /** Results left out because the title is not Arabic: a French recap is no use here. */
  foreign: number;
  kindSource: "youtube" | "duration";
  savedAt: string;
}

/** Arabic words that describe a recap rather than name a film. */
const GENERIC_AR = new Set([
  "ملخص",
  "ملخصات",
  "فيلم",
  "افلام",
  "أفلام",
  "شرح",
  "نهاية",
  "قصة",
  "كامل",
  "كاملة",
  "بالعربي",
  "مترجم",
  "جديد",
  "الجديد",
  "من",
  "عن",
  "في",
  "على",
  "كل",
  "احسن",
  "أحسن",
]);

/**
 * Is this video about the film in the query?
 *
 * A Latin film name (how his titles spell it) has to appear in the title, allowing one
 * side to sit inside the other ("Substance" inside "The Substance"). An Arabic-only query
 * falls back to its distinctive words, all of which have to be in the title.
 */
export function aboutFilm(title: string, query: string): boolean {
  const queryKeys = filmKeys(query);
  if (queryKeys.length > 0) {
    const titleKeys = filmKeys(title);
    return queryKeys.some((key) =>
      titleKeys.some((candidate) => candidate === key || candidate.includes(key) || key.includes(candidate)),
    );
  }
  const tokens = normArabic(query)
    .split(" ")
    .filter((token) => token.length >= 3 && !GENERIC_AR.has(token));
  const haystack = normArabic(title);
  if (tokens.length === 0) {
    const full = normArabic(query);
    return full.length > 0 && haystack.includes(full);
  }
  return tokens.every((token) => haystack.includes(token));
}

/**
 * Filter to the videos that name the film, then take the top five by views of each kind.
 * `kinds` is YouTube's own answer per video id; anything it did not answer for falls back
 * to the length rule, and the result says which rule produced the split.
 */
export function rankFilmTop(
  videos: YtVideo[],
  query: string,
  channels: YtChannel[] = [],
  kinds?: Map<string, "short" | "long">,
  now = Date.now(),
): FilmTopResult {
  const subsById = new Map(channels.map((channel) => [channel.id, channel.subscribers]));
  // His audience is Arabic, so a result that is not is left out before the film check.
  const { arabic, foreign } = splitByTitleLanguage(videos);
  const matched = arabic.filter((video) => video.id && aboutFilm(video.title, query));
  const fromYouTube = matched.length > 0 && matched.every((video) => kinds?.has(video.id));
  const kindSource: "youtube" | "duration" = fromYouTube ? "youtube" : "duration";
  const kindOf = (video: YtVideo): "short" | "long" | null => {
    if (fromYouTube) return kinds?.get(video.id) ?? null;
    if (video.durationSec > 0) return video.durationSec <= 180 ? "short" : "long";
    return null;
  };
  const rows: FilmTopRow[] = matched.map((video) => ({
    id: video.id,
    title: video.title,
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    subscribers: subsById.get(video.channelId) ?? null,
    views: video.views,
    publishedAt: video.publishedAt,
    ageDays: Math.round(ageDays(video.publishedAt, now)),
    thumbnail: video.thumbnail,
    durationSec: video.durationSec,
    kind: kindOf(video),
  }));
  const byViews = (a: FilmTopRow, b: FilmTopRow) => b.views - a.views;
  const longs = rows.filter((row) => row.kind !== "short").sort(byViews);
  const shorts = rows.filter((row) => row.kind === "short").sort(byViews);
  return {
    query,
    long: longs.slice(0, FILM_TOP_LIMIT),
    short: shorts.slice(0, FILM_TOP_LIMIT),
    considered: videos.length,
    matched: rows.length,
    dropped: arabic.length - rows.length,
    foreign: foreign.length,
    kindSource,
    savedAt: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ cache */

const memory = new Map<string, { at: number; value: FilmTopResult }>();

export function filmCacheKey(query: string): string {
  const hash = createHash("sha1").update(normArabic(query)).digest("hex").slice(0, 24);
  return `film:v1:${hash}`;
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
