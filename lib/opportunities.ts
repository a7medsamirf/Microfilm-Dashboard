/**
 * The opportunity finder: which films are worth a video right now.
 *
 * It works from one sample of the Arabic recap niche — the videos YouTube returns for a
 * handful of niche searches — and scores every film that sample mentions. Nothing here
 * invents a search-volume number: no public API exposes one. Demand is how fast the
 * videos about that film collect views; competition is how many strong videos and
 * channels already cover it and how fresh they are.
 *
 * Pure functions only, so the page, a script or a test can run the same numbers.
 */

import { filmKeys } from "./archive";
import { ageDays, isArabicTitle, median } from "./vidiq";
import type { YtChannel, YtVideo } from "./youtube";

/** A result this big is a "strong" result: someone already won on this film. */
export const STRONG_VIEWS = 100_000;

/** Below this many videos the numbers are a hint, not a measurement. */
export const THIN_SAMPLE = 2;

/** How many topics the page lists. */
export const MAX_TOPICS = 12;

export interface Opportunity {
  /** Canonical film key: lower-case, articles dropped ("the substance" -> "substance"). */
  key: string;
  /** The film name as the sampled titles spell it. */
  film: string;
  /** A ready Arabic title for his channel, in the shape the ideas page uses. */
  title: string;
  /** Videos about this film in the sample. */
  videos: number;
  /** Distinct channels that covered it. */
  channels: number;
  /** Age of the newest video about it, in days. */
  newestDays: number;
  /** Median views per day across those videos — the demand proxy. */
  medianViewsPerDay: number;
  /** The best video about it. */
  bestViews: number;
  /** Videos about it above STRONG_VIEWS. */
  strong: number;
  /** Share of them published in the last 30 days. */
  freshShare: number;
  demand: number; // 0-100
  competition: number; // 0-100
  score: number; // 0-100
  /** True when the sample for this film is too small to lean on. */
  thin: boolean;
}

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

/** Log-scale score: `value` reaching `full` gives 100. */
function logScore(value: number, full: number): number {
  if (!(value > 0)) return 0;
  return clamp(Math.round((Math.log10(1 + value) / Math.log10(1 + full)) * 100));
}

const LATIN_RUN = /[A-Za-z][A-Za-z0-9'’.:&!?-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9'’.:&!?-]*)*/g;

function normKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(" ");
}

/** Latin words that are grammar, not a film: a French title must not become a topic. */
const LATIN_STOP = new Set([
  "du", "de", "la", "le", "les", "des", "un", "une", "et", "en", "el", "il", "al", "of", "and", "in", "on", "to",
  "the", "a", "an", "for", "with", "film", "movie",
]);

/** "the substance" and "substance" are the same film; the article is not part of the name. */
function canonical(key: string): string {
  return key.replace(/^(the|a|an) /, "");
}

interface NamedFilm {
  key: string;
  film: string;
}

/**
 * Every film a title names, keyed canonically and spelled the way the title spells it.
 * Titles with no Latin film name (an Arabic-only title) name no film we can group by,
 * which is why they are left out instead of being guessed at.
 */
export function filmsOfTitle(title: string): NamedFilm[] {
  const keys = filmKeys(title);
  if (keys.length === 0) return [];
  const runs = (title.match(LATIN_RUN) ?? []).map((run) => run.trim()).filter(Boolean);
  const out = new Map<string, string>();
  for (const key of keys) {
    const canonicalKey = canonical(key);
    if (!canonicalKey) continue;
    // A key made only of grammar words names no film.
    if (canonicalKey.split(" ").every((token) => LATIN_STOP.has(token))) continue;
    // The label keeps the film's real spelling from the title, not the normalised key.
    let label = canonicalKey;
    for (const run of runs) {
      const normalised = normKey(run);
      if (normalised === key || normalised === canonicalKey || normalised.includes(canonicalKey)) {
        label = run;
        break;
      }
    }
    const existing = out.get(canonicalKey);
    if (!existing || label.length > existing.length) out.set(canonicalKey, label);
  }
  return [...out].map(([key, film]) => ({ key, film }));
}

export interface OpportunitySeed {
  query: string;
  videos: YtVideo[];
}

/**
 * Group the sampled videos by the film they name, then score each film.
 *
 * demand      = median views/day of the videos about it (log scale, 20k/day = 100)
 * competition = strong results + how many channels covered it + how big those channels
 *               are, plus a nudge when most of the coverage is fresh
 * score       = demand 55% + (100 - competition) 45%
 */
export function buildOpportunities(
  seeds: OpportunitySeed[],
  channels: YtChannel[] = [],
  now = Date.now(),
): Opportunity[] {
  const subsById = new Map(channels.map((channel) => [channel.id, channel.subscribers]));
  const seen = new Set<string>();
  const groups = new Map<string, { film: string; videos: YtVideo[] }>();

  for (const seed of seeds) {
    for (const video of seed.videos) {
      // The same video comes back from more than one search; it counts once.
      if (!video.id || seen.has(video.id)) continue;
      seen.add(video.id);
      // His audience is Arabic: a French or English recap is not the same market, and its
      // Latin title would otherwise turn into a topic of its own.
      if (!isArabicTitle(video.title)) continue;
      for (const named of filmsOfTitle(video.title)) {
        const group = groups.get(named.key);
        if (group) group.videos.push(video);
        else groups.set(named.key, { film: named.film, videos: [video] });
      }
    }
  }

  const rows: Opportunity[] = [];
  for (const [key, group] of groups) {
    const videos = group.videos;
    const channelIds = [...new Set(videos.map((video) => video.channelId).filter(Boolean))];
    const subs = channelIds
      .map((id) => subsById.get(id))
      .filter((value): value is number => typeof value === "number");
    const medianSubs = subs.length ? median(subs) : null;
    const medianViewsPerDay = Math.round(median(videos.map((video) => video.views / ageDays(video.publishedAt, now))));
    const fresh = videos.filter((video) => ageDays(video.publishedAt, now) <= 30).length;
    const freshShare = videos.length ? fresh / videos.length : 0;
    const strong = videos.filter((video) => video.views >= STRONG_VIEWS).length;
    const newestDays = Math.round(Math.min(...videos.map((video) => ageDays(video.publishedAt, now))));

    // Each part is a 0-100 score scaled into its own share of the total: 40 + 35 + 25 + 8.
    const demand = logScore(medianViewsPerDay, 20_000);
    const strongPart = (strong / videos.length) * 40;
    const channelPart = logScore(channelIds.length, 12) * 0.35;
    const sizePart = (medianSubs === null ? 50 : logScore(medianSubs, 5_000_000)) * 0.25;
    const freshnessPart = freshShare > 0.6 ? 8 : 0;
    const competition = clamp(Math.round(strongPart + channelPart + sizePart + freshnessPart));

    rows.push({
      key,
      film: group.film,
      title: `ملخص فيلم ${group.film} | شرح النهاية`,
      videos: videos.length,
      channels: channelIds.length,
      newestDays,
      medianViewsPerDay,
      bestViews: Math.max(...videos.map((video) => video.views)),
      strong,
      freshShare,
      demand,
      competition,
      score: clamp(Math.round(demand * 0.55 + (100 - competition) * 0.45)),
      thin: videos.length < THIN_SAMPLE,
    });
  }

  return rows
    .sort((a, b) => b.score - a.score || b.demand - a.demand || b.medianViewsPerDay - a.medianViewsPerDay)
    .slice(0, MAX_TOPICS);
}

/** How much of the sample the finder could actually read. */
export function sampleSummary(seeds: OpportunitySeed[]): { searches: number; videos: number } {
  const ids = new Set<string>();
  for (const seed of seeds) for (const video of seed.videos) if (video.id) ids.add(video.id);
  return { searches: seeds.length, videos: ids.size };
}
