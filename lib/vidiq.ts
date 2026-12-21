/**
 * vidIQ-style scoring logic. Pure functions, no fetching, so the same
 * code feeds the API routes, the server pages and the offline manual
 * tools. Every metric here is an estimate built from YouTube Data API
 * results — never vidIQ's proprietary numbers — and the UI labels it.
 */

import type { TrendingBundle, YtChannel, YtVideo } from "./youtube";
import { queryLang, resultScript, scriptTally, type QueryLang, type ResultScript } from "./query-lang";
import type { SearchScore } from "./search-score";
import type { DashboardData, TopicRow } from "./types";

/* ------------------------------------------------------------- helpers */

export function median(values: number[]): number {
  const nums = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

const ARABIC_CHARS = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_CHARS = /[A-Za-z]/g;

/**
 * His audience is Arabic, so a result counts as Arabic when its title carries Arabic
 * letters and not more Latin ones than Arabic ones. A film name in Latin script
 * ("ملخص فيلم The Mist") still passes; a French or English-only title does not.
 */
export function isArabicTitle(title: string): boolean {
  const arabic = (title.match(ARABIC_CHARS) ?? []).length;
  if (arabic < 3) return false;
  const latin = (title.match(LATIN_CHARS) ?? []).length;
  return arabic >= latin;
}

export function splitByTitleLanguage(videos: YtVideo[]): { arabic: YtVideo[]; foreign: YtVideo[] } {
  const arabic: YtVideo[] = [];
  const foreign: YtVideo[] = [];
  for (const video of videos) (isArabicTitle(video.title) ? arabic : foreign).push(video);
  return { arabic, foreign };
}

export function ageDays(iso: string, now = Date.now()): number {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 365;
  return Math.max(0.04, (now - t) / 86400_000);
}

export function viewsPerDay(video: YtVideo, now = Date.now()): number {
  return video.views / ageDays(video.publishedAt, now);
}

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

/** Log-scale score: value reaches `full` -> 100. */
function logScore(value: number, full: number): number {
  if (value <= 0) return 0;
  return clamp(Math.round((Math.log10(1 + value) / Math.log10(1 + full)) * 100));
}

/* ---------------------------------------------------- keyword research */

export type TrendDirection = "rising" | "steady" | "falling";

/** One tag (or hashtag) and how many of the analysed videos use it. */
export interface TagStat {
  tag: string;
  /** How many videos in the result set carry this tag. */
  count: number;
  /** count / videos analysed, 0-1. */
  share: number;
}

/** A ranking video with the fields the keyword screen shows. */
export type KeywordVideo = YtVideo & {
  /** YouTube's own answer where it has one, otherwise the length rule for the whole list. */
  kind: "short" | "long" | null;
  /** The script the title is written in, so the screen can show the ones that match the query. */
  script: ResultScript;
  viewsPerDay: number;
  subs: number | null;
  /** #hashtags found in the title and description (YouTube only shows the first three). */
  hashtags: string[];
  /** YouTube's own topic categories, e.g. "Film". */
  topics: string[];
};

export interface KeywordLanguage {
  query: QueryLang;
  matched: number;
  ar: number;
  latin: number;
  other: number;
}

export interface KeywordAnalysis {
  query: string;
  results: number;
  /** Median views across the ranking videos. */
  medianViews: number;
  /** Median views/day of the ranking videos — the demand proxy. */
  medianViewsPerDay: number;
  /** Share of ranking videos published in the last 30 days. */
  freshShare: number;
  /** Median subscriber count of the ranking channels (competition proxy). */
  medianChannelSubs: number | null;
  demand: number; // 0-100
  competition: number; // 0-100
  score: number; // 0-100 opportunity score
  trend: TrendDirection;
  videos: KeywordVideo[];
  /** Where the long/Shorts split came from: YouTube's own routing, or the length rule. */
  kindSource: "youtube" | "duration";
  /** Non-Arabic results left out of these numbers, so the screen can say so. */
  language: KeywordLanguage;
  search?: { primary: SearchScore; all: SearchScore };
  shorts: number;
  longs: number;
  /** Tags used by more than one ranking video, most common first. */
  tags: TagStat[];
  /** Hashtags found across the ranking videos, most common first. */
  hashtags: TagStat[];
}

export function analyzeKeyword(
  query: string,
  videos: YtVideo[],
  channels: YtChannel[],
  kinds?: Map<string, "short" | "long">,
): KeywordAnalysis {
  const subsById = new Map(channels.map((c) => [c.id, c.subscribers]));
  const now = Date.now();
  // One rule for the whole list: YouTube's own type when it answered for every video,
  // otherwise the length rule for all of them (a Short can run to 3 minutes).
  const fromYouTube = videos.length > 0 && videos.every((v) => kinds?.has(v.id));
  const kindSource: "youtube" | "duration" = fromYouTube ? "youtube" : "duration";
  const kindFor = (video: YtVideo): "short" | "long" | null => {
    if (fromYouTube) return kinds?.get(video.id) ?? null;
    if (video.durationSec > 0) return video.durationSec <= 180 ? "short" : "long";
    return null;
  };
  const enriched: KeywordVideo[] = videos.map((video) => ({
    ...video,
    kind: kindFor(video),
    script: resultScript(video.title),
    viewsPerDay: Math.round(viewsPerDay(video, now)),
    subs: subsById.get(video.channelId) ?? null,
    hashtags: hashtagsOf(video),
    topics: video.topics ?? [],
  }));

  const medianViews = Math.round(median(enriched.map((v) => v.views)));
  const medianVpd = Math.round(median(enriched.map((v) => v.viewsPerDay)));
  const fresh = enriched.filter((v) => ageDays(v.publishedAt, now) <= 30).length;
  const freshShare = enriched.length ? fresh / enriched.length : 0;
  const subsValues = enriched.map((v) => v.subs).filter((n): n is number => n !== null);
  const medianSubs = subsValues.length ? Math.round(median(subsValues)) : null;

  // Demand: how fast the average ranking video collects views.
  const demand = logScore(medianVpd, 20000);
  // Competition: channel size needed to rank + how fresh you must be.
  const sizePart = medianSubs === null ? 50 : logScore(medianSubs, 5_000_000);
  const competition = clamp(Math.round(sizePart * 0.7 + (1 - freshShare) * 30));

  // Trend: recent uploads (<=30d) out-pacing older ones means rising interest.
  const recentVpd = median(
    enriched.filter((v) => ageDays(v.publishedAt, now) <= 30).map((v) => v.viewsPerDay),
  );
  const olderVpd = median(
    enriched.filter((v) => ageDays(v.publishedAt, now) > 30).map((v) => v.viewsPerDay),
  );
  let trend: TrendDirection = "steady";
  if (recentVpd > 0 && olderVpd > 0) {
    if (recentVpd >= olderVpd * 1.5) trend = "rising";
    else if (recentVpd <= olderVpd * 0.6) trend = "falling";
  } else if (recentVpd > 0 && olderVpd === 0) {
    trend = "rising";
  }

  const trendBonus = trend === "rising" ? 8 : trend === "falling" ? -8 : 0;
  const score = clamp(Math.round(demand * 0.55 + (100 - competition) * 0.45 + trendBonus));
  const lang = queryLang(query);
  const tally = scriptTally(enriched.map((video) => video.script));
  const matchedInLang = lang === "none" ? enriched.length : lang === "ar" ? tally.ar : tally.latin;

  return {
    query,
    results: enriched.length,
    medianViews,
    medianViewsPerDay: medianVpd,
    freshShare,
    medianChannelSubs: medianSubs,
    demand,
    competition,
    score,
    trend,
    videos: enriched,
    kindSource,
    language: { query: lang, matched: matchedInLang, ar: tally.ar, latin: tally.latin, other: tally.other },
    shorts: enriched.filter((v) => v.kind === "short").length,
    longs: enriched.filter((v) => v.kind !== "short").length,
    tags: tagFrequency(enriched, 15),
    hashtags: hashtagFrequency(enriched, 12),
  };
}

/* --------------------------------------------------- tags and hashtags */

/** #hashtags in the title and description, deduplicated, in order of appearance. */
export function hashtagsOf(video: { title?: string; description?: string }): string[] {
  const text = `${video.title ?? ""}\n${video.description ?? ""}`;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/#[\p{L}\p{N}_]{2,}/gu)) {
    const key = normArabic(match[0]);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(match[0]);
  }
  return out;
}

/** How many of the videos carry each tag: count plus the share of the result set. */
export function tagFrequency(videos: YtVideo[], limit = 15): TagStat[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const video of videos) {
    const seen = new Set<string>();
    for (const raw of video.tags ?? []) {
      const label = String(raw ?? "").trim().replace(/\s+/g, " ");
      const key = normArabic(label);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const hit = counts.get(key);
      if (hit) hit.count += 1;
      else counts.set(key, { label, count: 1 });
    }
  }
  return rankTagStats(counts, videos.length, limit);
}

/** The same counting for hashtags, so the screen can show both. */
export function hashtagFrequency(videos: Array<{ title?: string; description?: string }>, limit = 12): TagStat[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const video of videos) {
    const seen = new Set<string>();
    for (const tag of hashtagsOf(video)) {
      const key = normArabic(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const hit = counts.get(key);
      if (hit) hit.count += 1;
      else counts.set(key, { label: tag, count: 1 });
    }
  }
  return rankTagStats(counts, videos.length, limit);
}

function rankTagStats(
  counts: Map<string, { label: string; count: number }>,
  videos: number,
  limit: number,
): TagStat[] {
  const total = videos || 1;
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry) => ({ tag: entry.label, count: entry.count, share: entry.count / total }));
}

/* ------------------------------------------------------------ outliers */

/** YouTube counts anything up to 3 minutes as a Short. */
export const SHORTS_MAX_SEC = 180;

export type VideoKind = "short" | "long";

/** The fields the outlier finder needs. A full YtVideo satisfies it, and pages can pass a lean copy. */
export type OutlierVideo = Pick<
  YtVideo,
  "id" | "title" | "channelTitle" | "publishedAt" | "views" | "durationSec" | "thumbnail"
>;

export function videoKind(video: OutlierVideo): VideoKind {
  return video.durationSec > 0 && video.durationSec <= SHORTS_MAX_SEC ? "short" : "long";
}

export interface OutlierFilters {
  /** Only videos published in the last N days. 0 / undefined = no limit. */
  sinceDays?: number;
  /** Minimum length in seconds. */
  minSec?: number;
  /** Maximum length in seconds. 0 / undefined = no limit. */
  maxSec?: number;
  kind?: "all" | VideoKind;
}

/** Length, age and Shorts/long filters. Unknown length (0) never counts as a Short. */
export function filterVideos(videos: OutlierVideo[], filters: OutlierFilters = {}, now = Date.now()): OutlierVideo[] {
  const { sinceDays = 0, minSec = 0, maxSec = 0, kind = "all" } = filters;
  return videos.filter((video) => {
    if (sinceDays > 0 && ageDays(video.publishedAt, now) > sinceDays) return false;
    if (minSec > 0 && video.durationSec > 0 && video.durationSec < minSec) return false;
    if (maxSec > 0 && video.durationSec > maxSec) return false;
    if (kind !== "all" && videoKind(video) !== kind) return false;
    return true;
  });
}

export interface OutlierRow {
  video: OutlierVideo;
  multiple: number; // views vs channel median
  viewsPerDay: number;
  /** Views divided by the video's age in hours — the "is it still moving" number. */
  viewsPerHour: number;
  ageDays: number;
  kind: VideoKind;
  isShort: boolean;
}

export function findOutliers(
  videos: OutlierVideo[],
  filters: OutlierFilters = {},
  now = Date.now(),
): { rows: OutlierRow[]; medianViews: number; considered: number } {
  const list = filterVideos(videos, filters, now);
  const medianViews = Math.round(median(list.map((v) => v.views))) || 1;
  const rows = list
    .map((video) => {
      const age = ageDays(video.publishedAt, now);
      return {
        video,
        multiple: Math.round((video.views / medianViews) * 10) / 10,
        viewsPerDay: Math.round(video.views / age),
        viewsPerHour: Math.round(video.views / (age * 24)),
        ageDays: Math.round(age * 10) / 10,
        kind: videoKind(video),
        isShort: videoKind(video) === "short",
      };
    })
    .sort((a, b) => b.multiple - a.multiple);
  return { rows, medianViews, considered: list.length };
}

/* --------------------------------------------------------- SEO scoring */

export interface SeoCheck {
  key: string;
  passed: boolean;
  weight: number;
  detail?: string;
}

export interface SeoInput {
  title: string;
  description: string;
  tags: string[];
  views: number | null;
  likes: number | null;
  comments: number | null;
  isShort: boolean;
}

export interface SeoResult {
  score: number; // 0-100
  checks: SeoCheck[];
}

const HOOK_WORDS = ["ملخص", "شرح", "النهاية", "قصة", "كامل", "نهاية"];

export function scoreVideoSeo(input: SeoInput): SeoResult {
  const title = input.title.trim();
  const desc = input.description.trim();
  const checks: SeoCheck[] = [];

  checks.push({
    key: "title_len",
    passed: title.length >= 30 && title.length <= 70,
    weight: 16,
    detail: `${title.length}`,
  });
  checks.push({ key: "title_hook", passed: HOOK_WORDS.some((w) => title.includes(w)), weight: 10 });
  checks.push({ key: "title_number", passed: /\d|19\d\d|20[0-3]\d/.test(title), weight: 8 });
  checks.push({ key: "title_separator", passed: /[|–—:-]/.test(title), weight: 6 });
  checks.push({ key: "desc_len", passed: desc.length >= 150, weight: 14, detail: `${desc.length}` });
  checks.push({
    key: "desc_chapters",
    passed: /\d{1,2}:\d{2}/.test(desc),
    weight: 10,
  });
  checks.push({
    key: "desc_links",
    passed: /https?:\/\//.test(desc),
    weight: 6,
  });
  checks.push({
    key: "desc_hashtags",
    passed: (desc.match(/#[^\s#]+/g) ?? []).length >= 2,
    weight: 6,
  });
  checks.push({ key: "tags_count", passed: input.tags.length >= 6, weight: 10, detail: `${input.tags.length}` });
  checks.push({
    key: "tags_match",
    passed: input.tags.some((tag) => title.includes(tag.split(" ")[0]) && tag.length > 2),
    weight: 6,
  });

  if (!input.isShort && input.views !== null && input.views > 0 && input.likes !== null) {
    const ratio = input.likes / input.views;
    checks.push({ key: "engagement", passed: ratio >= 0.02, weight: 8, detail: `${(ratio * 100).toFixed(1)}%` });
  }

  const total = checks.reduce((sum, c) => sum + c.weight, 0);
  const got = checks.filter((c) => c.passed).reduce((sum, c) => sum + c.weight, 0);
  return { score: Math.round((got / total) * 100), checks };
}

export function videoToSeoInput(video: YtVideo): SeoInput {
  return {
    title: video.title,
    description: video.description ?? "",
    tags: video.tags ?? [],
    views: video.views,
    likes: video.likes,
    comments: video.comments,
    isShort: video.durationSec > 0 && video.durationSec <= 90,
  };
}

/* --------------------------------------------------------- daily ideas */

export interface IdeaCard {
  id: string;
  title: string;
  movie: string;
  reason: string;
  evidenceViews: number | null;
  evidenceDays: number | null;
  demand: "very_high" | "high" | "medium";
  format: "short" | "long" | "both";
  tags: string[];
  /** YouTube thumbnail URL of the video the idea came from. */
  thumbnail?: string;
}

/** Deterministic daily shuffle so "today's ideas" rotate once per day. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed;
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const MOVIE_RE = /(?:فيلم|movie)\s+([^|،,()]+?)(?:\s*[|،,(]|$)/i;

function guessMovie(title: string): string {
  const m = title.match(MOVIE_RE);
  const name = (m?.[1] ?? title).trim();
  return name.length > 40 ? `${name.slice(0, 40)}…` : name;
}

/** Ideas from live trending niche videos (API path). */
export function ideasFromTrending(bundles: TrendingBundle[], count = 8): IdeaCard[] {
  const daySeed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const seen = new Set<string>();
  const pool: IdeaCard[] = [];
  for (const bundle of bundles) {
    for (const video of bundle.videos) {
      const movie = guessMovie(video.title);
      const key = movie.toLowerCase();
      if (seen.has(key) || video.views < 1000) continue;
      seen.add(key);
      const daysLive = Math.round(ageDays(video.publishedAt));
      const vpd = viewsPerDay(video);
      pool.push({
        id: video.id,
        title: `ملخص فيلم ${movie} | شرح النهاية`,
        movie,
        reason: `فيديو مشابه على "${bundle.query}" جاب ${Math.round(vpd).toLocaleString("en-US")} مشاهدة كل يوم`,
        evidenceViews: video.views,
        evidenceDays: daysLive,
        demand: vpd > 8000 ? "very_high" : vpd > 2500 ? "high" : "medium",
        format: video.durationSec <= 90 ? "short" : "both",
        tags: ["ملخص فيلم", `فيلم ${movie}`, "شرح النهاية", "افلام اجنبي مترجم"],
        thumbnail: video.thumbnail,
      });
    }
  }
  return seededShuffle(pool, daySeed).slice(0, count);
}

/** Ideas from the sheet's topics tab (no-API fallback). */
export function ideasFromTopics(topics: TopicRow[], count = 6): IdeaCard[] {
  const daySeed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const pool: IdeaCard[] = topics.map((topic, i) => ({
    id: `topic-${i}`,
    title: `ملخص فيلم ${topic.title} | شرح النهاية`,
    movie: topic.title,
    reason: topic.reason || "مسجل في شيت المواضيع",
    evidenceViews: null,
    evidenceDays: null,
    demand:
      topic.demandLevel === "very_high"
        ? "very_high"
        : topic.demandLevel === "high" || topic.demandLevel === "steady"
          ? "high"
          : "medium",
    format: topic.formatRaw.includes("شورت") ? "both" : "long",
    tags: ["ملخص فيلم", `فيلم ${topic.title}`, "شرح النهاية"],
  }));
  return seededShuffle(pool, daySeed).slice(0, count);
}

/* ---------------------------------------------------------- achievements */

export interface Achievement {
  key: string;
  unlocked: boolean;
  progress: number; // 0-100
  current: number;
  target: number;
}

export function buildAchievements(
  stats: { subscribers: number; views: number; videoCount: number } | null,
  data: DashboardData,
): Achievement[] {
  const subs = stats?.subscribers ?? data.metrics.subscribers ?? 0;
  const views28 = data.metrics.views28 ?? 0;
  const hoursLong = data.thresholds.find((t) => t.key === "hours_12m")?.current ?? null;
  const videos = stats?.videoCount ?? null;
  const logStreak = data.log.length;

  const row = (key: string, current: number, target: number): Achievement => ({
    key,
    unlocked: current >= target,
    progress: clamp(Math.round((current / target) * 100)),
    current,
    target,
  });

  const list: Achievement[] = [
    row("subs_100", subs, 100),
    row("subs_500", subs, 500),
    row("subs_1000", subs, 1000),
    row("subs_5000", subs, 5000),
    row("subs_10000", subs, 10000),
    row("views28_5k", views28, 5000),
    row("views28_25k", views28, 25000),
    row("views28_100k", views28, 100000),
  ];
  if (hoursLong !== null) {
    list.push(row("hours_4000", Math.round(hoursLong), 4000));
  }
  if (videos !== null) {
    list.push(row("videos_50", videos, 50));
    list.push(row("videos_200", videos, 200));
  }
  list.push(row("log_30", logStreak, 30));
  return list;
}

/* ------------------------------------------- own-uploads keyword fallback */

/** Arabic-tolerant normalisation: strips diacritics, unifies alef/ya/ta-marbuta. */
export function normArabic(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface OwnKeywordRow {
  id: string;
  title: string;
  /** YouTube thumbnail URL (or the local mock one); the row falls back to ytimg by id. */
  thumbnail?: string;
  views: number;
  viewsPerHour: number;
  ageDays: number;
  publishedAt: string;
}

export interface OwnKeywordMatch {
  query: string;
  /** His own uploads whose title contains every word of the query. */
  matched: OwnKeywordRow[];
  totalViews: number;
  medianViews: number;
  channelMedianViews: number;
  best: OwnKeywordRow | null;
}

/**
 * The cheap answer when search.list is out of quota: look inside his own uploads
 * (already fetched from the uploads playlist) for videos that carry the words.
 * It says nothing about niche demand — the UI labels it that way.
 */
export function analyzeOwnUploads(query: string, videos: OutlierVideo[], now = Date.now()): OwnKeywordMatch {
  const tokens = normArabic(query).split(" ").filter((t) => t.length >= 2);
  const rows: OwnKeywordRow[] = videos.map((video) => {
    const age = ageDays(video.publishedAt, now);
    return {
      id: video.id,
      title: video.title,
      thumbnail: video.thumbnail,
      views: video.views,
      viewsPerHour: Math.round(video.views / (age * 24)),
      ageDays: Math.round(age * 10) / 10,
      publishedAt: video.publishedAt,
    };
  });
  const matched = rows
    .filter((row) => {
      const title = normArabic(row.title);
      return tokens.length > 0 && tokens.every((token) => title.includes(token));
    })
    .sort((a, b) => b.views - a.views);
  return {
    query,
    matched,
    totalViews: matched.reduce((s, r) => s + r.views, 0),
    medianViews: Math.round(median(matched.map((r) => r.views))),
    channelMedianViews: Math.round(median(rows.map((r) => r.views))),
    best: matched[0] ?? null,
  };
}
