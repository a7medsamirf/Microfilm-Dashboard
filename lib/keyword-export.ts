/**
 * The JSON file the keyword analysis hands over.
 *
 * His ask: «فى تابه اشهر 5 فيدوهات عن الفيلم فيها تحميل ملف جيسون والتابه الخاصه ب تحليل كلمة
 * مفيش فيها تحميل جيسون» — the film tab had a download and the analysis tab did not. This file
 * does for one keyword what lib/film-top-export.ts does for one film: the query, the numbers
 * the screen prints, and every result the search returned with every field the app holds for
 * it, including the script its title is written in and the fields the screen derives.
 *
 * The screen is narrower than the answer. It draws the first twenty rows of each list, and it
 * shows only the results in the language he typed unless he asks for the rest, so a card is
 * never the whole answer. The file keeps all of it: every row the search returned, numbered
 * inside its own list, plus the language tally that says which of them the screen opened on.
 * The note inside the file says the same thing in his own words.
 *
 * Pure functions, no React and no Node built-ins, so the screen can build the file in the
 * browser without pulling the server-only modules the route uses.
 */

import type { KeywordAnalysis, KeywordLanguage, KeywordVideo, TagStat, TrendDirection } from "./vidiq";
import type { ResultScript } from "./query-lang";
import type { SearchScore } from "./search-score";
import { lengthLabel } from "./film-top-export";

/** One row of the file: every field the app holds for a result, none of them shortened. */
export interface KeywordExportRow {
  /** Position inside its own list, 1 is the first the search returned. */
  rank: number;
  list: "long" | "short";
  id: string;
  url: string;
  title: string;
  /** The script the title is written in, which is what the language line is counted from. */
  script: ResultScript;
  channelId: string;
  channelTitle: string;
  /** Channel subscribers, null when YouTube did not answer for the channel. */
  subscribers: number | null;
  views: number;
  viewsPerDay: number;
  likes: number | null;
  comments: number | null;
  /** Length in seconds, and the same length as mm:ss for reading. */
  durationSec: number;
  length: string;
  publishedAt: string;
  /** Days between publish and the moment the file was written, one decimal. */
  ageDays: number;
  /** YouTube's own type where it answered, otherwise the length rule the screen used. */
  kind: "long" | "short" | null;
  thumbnail: string;
  tags: string[];
  hashtags: string[];
  topics: string[];
  description: string;
}

/** The numbers the score pills, the four boxes and the trend badge are built from. */
export interface KeywordExportSummary {
  /** Results the search returned for the query, every language, before anything was filtered. */
  results: number;
  longs: number;
  shorts: number;
  /** Rows in the file, the two lists together. */
  rows: number;
  /** Where the long/Shorts split came from. */
  kindSource: "youtube" | "duration";
  /** Median views across the ranking videos. */
  medianViews: number;
  /** Median views/day of the ranking videos, the demand proxy. */
  medianViewsPerDay: number;
  /** Median subscriber count of the ranking channels, null when YouTube answered for none. */
  medianChannelSubs: number | null;
  /** Share of the ranking videos published in the last 30 days, 0-1. */
  freshShare: number;
  /** The three scores, 0-100, and the trend the score was read with. */
  demand: number;
  competition: number;
  score: number;
  trend: TrendDirection;
}

export interface KeywordExport {
  app: string;
  exportVersion: number;
  /** When the file was written, ISO, and the same day as yyyy-mm-dd. */
  exportedAt: string;
  exportedOn: string;
  /** What he typed. */
  query: string;
  summary: KeywordExportSummary;
  /** The summary lines as the screen shows them, in the screen's language. */
  summaryLines: string[];
  /** Anything the file needs to explain about itself. */
  notes: string[];
  /** The language he typed, and how the results split across scripts. */
  language: KeywordLanguage;
  /** The search score panel, when the route computed one: his own language, then all of them. */
  search?: { primary: SearchScore; all: SearchScore };
  /** Tags and hashtags as the two panels list them, most common first. */
  tags: TagStat[];
  hashtags: TagStat[];
  /** The two lists the screen shows, split by the same rule it splits them with. */
  long: KeywordExportRow[];
  short: KeywordExportRow[];
}

/**
 * Days since publish, read at the moment of the export rather than at the moment of the
 * search, so the age in the file and the date in its name belong to the same instant.
 */
function ageInDays(publishedAt: string, at: Date): number {
  const t = new Date(publishedAt).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.round(Math.max(0, (at.getTime() - t) / 86400_000) * 10) / 10;
}

function exportRow(video: KeywordVideo, rank: number, list: "long" | "short", at: Date): KeywordExportRow {
  return {
    rank,
    list,
    id: video.id,
    url: `https://www.youtube.com/watch?v=${video.id}`,
    title: video.title,
    script: video.script,
    channelId: video.channelId,
    channelTitle: video.channelTitle,
    subscribers: video.subs ?? null,
    views: video.views,
    viewsPerDay: video.viewsPerDay,
    likes: video.likes ?? null,
    comments: video.comments ?? null,
    durationSec: video.durationSec,
    length: lengthLabel(video.durationSec),
    publishedAt: video.publishedAt,
    ageDays: ageInDays(video.publishedAt, at),
    kind: video.kind,
    thumbnail: video.thumbnail,
    tags: video.tags ?? [],
    hashtags: video.hashtags ?? [],
    topics: video.topics ?? [],
    description: video.description ?? "",
  };
}

/** Local calendar day, yyyy-mm-dd, so the file is named for the day he downloaded it. */
function localDate(at: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** A short, stable code for a query with no Latin letters, so the file name stays unique. */
function shortCode(value: string): string {
  let hash = 5381;
  for (const char of value) hash = ((hash * 33) ^ (char.codePointAt(0) ?? 0)) >>> 0;
  return hash.toString(36).slice(0, 6);
}

/**
 * The file's name: the Latin words of the query and the day, e.g.
 * `microfilm-keyword-film-recap-2026-12-29.json`. A query written only in Arabic has no
 * filename-safe words, so it keeps a short code instead of a name. The film tab's files are
 * named `microfilm-keywords-…`, so the two downloads never land on the same name.
 */
export function keywordExportFileName(query: string, at: Date = new Date()): string {
  const words = (query.toLowerCase().match(/[a-z0-9]+/g) ?? []).slice(0, 8);
  const slug = words.join("-").slice(0, 60).replace(/^-+|-+$/g, "");
  return `microfilm-keyword-${slug || `kw-${shortCode(query)}`}-${localDate(at)}.json`;
}

/**
 * The whole answer as one object.
 *
 * `summaryLines` and `notes` are built by the screen, because they are copy in his language;
 * everything else comes straight from the analysis the route returned.
 */
export function buildKeywordExport(
  analysis: KeywordAnalysis,
  opts: { exportedAt?: Date; summaryLines?: string[]; notes?: string[] } = {},
): KeywordExport {
  const at = opts.exportedAt ?? new Date();
  // The same rule the screen splits with: a result with no kind of its own counts as long-form,
  // so a row never falls out of both lists.
  const long = analysis.videos.filter((video) => video.kind !== "short");
  const short = analysis.videos.filter((video) => video.kind === "short");
  const payload: KeywordExport = {
    app: "Microfilm Dashboard",
    exportVersion: 1,
    exportedAt: at.toISOString(),
    exportedOn: localDate(at),
    query: analysis.query,
    summary: {
      results: analysis.results,
      longs: long.length,
      shorts: short.length,
      rows: long.length + short.length,
      kindSource: analysis.kindSource,
      medianViews: analysis.medianViews,
      medianViewsPerDay: analysis.medianViewsPerDay,
      medianChannelSubs: analysis.medianChannelSubs,
      freshShare: analysis.freshShare,
      demand: analysis.demand,
      competition: analysis.competition,
      score: analysis.score,
      trend: analysis.trend,
    },
    summaryLines: opts.summaryLines ?? [],
    notes: opts.notes ?? [],
    language: analysis.language,
    tags: analysis.tags,
    hashtags: analysis.hashtags,
    long: long.map((video, index) => exportRow(video, index + 1, "long", at)),
    short: short.map((video, index) => exportRow(video, index + 1, "short", at)),
  };
  // The route only computes the search scores when it has a sample to compute them from. When
  // it did not, the key is left out instead of written as null, so a reader can tell the two apart.
  if (analysis.search) payload.search = analysis.search;
  return payload;
}

/** The file as text: pretty-printed, with the Arabic left as Arabic, and a closing newline. */
export function keywordExportText(payload: KeywordExport): string {
  return `${JSON.stringify(payload, null, 2)}\n`;
}
