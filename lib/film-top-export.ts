/**
 * The JSON file the film lookup hands over.
 *
 * His ask: «عايز يكون فى تحميل للداتا كلها بصيغه جيسون» — the download on the film tab
 * carries the whole answer, not just the cards on screen: the query, every spelling that
 * was searched, every summary number, and every row with all the fields the app holds
 * for it, including the script its title is written in and the query that found it.
 *
 * The route cuts each list to its top five before it answers (FILM_TOP_LIMIT), so five
 * long-form and five Shorts per block is all the screen ever receives. The file carries
 * exactly that, plus the number the search actually matched, so ten rows are never
 * mistaken for ten results. The note inside the file says the same thing in his own words.
 *
 * The answer has three blocks now: the query's own language, the Arabic-name expansion of a
 * Latin search, and every other language. All three go into the file, so nothing the screen
 * keeps behind a toggle is lost when he downloads it.
 *
 * Pure functions, no React and no Node built-ins, so the screen can build the file in the
 * browser without pulling the server-only modules the route uses.
 */

import type { FilmTopBlock, FilmTopResult, FilmTopRow } from "./film-top";
import type { FilmField } from "./film-match";
import type { QueryLang, ResultScript } from "./query-lang";

/** One row of the file: every field the app holds for a video, none of them shortened. */
export interface FilmExportRow {
  /** Position inside its own list, 1 is the highest views. */
  rank: number;
  /** Which block the row came from: the query's language, the Arabic name, or another one. */
  block: "query" | "arabicName" | "other";
  list: "long" | "short";
  id: string;
  url: string;
  title: string;
  /** The script the title is written in, and the query that returned this video first. */
  script: ResultScript;
  foundBy: string;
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
  ageDays: number;
  /** YouTube's own type where it answered, otherwise the length rule the screen used. */
  kind: "long" | "short" | null;
  /** Which field carried the film's name: the title, the description or the tags. */
  matchedOn: FilmField;
  thumbnail: string;
  tags: string[];
  hashtags: string[];
  topics: string[];
  description: string;
}

/** The numbers the summary lines on the screen are built from. */
export interface FilmExportSummary {
  /** The language he typed, which the main lists follow. */
  lang: QueryLang;
  /** Videos about the film the search found, in every language, before the top-five cut. */
  found: number;
  /** Distinct videos across every query. */
  unique: number;
  /** Results YouTube returned across all the queries, duplicates included. */
  considered: number;
  matchedBy: Record<FilmField, number>;
  /** Results in the query's language that name the film nowhere. */
  withoutName: number;
  /** Rows in the query's language, the Arabic-name block and the other-language block. */
  queryRows: number;
  arabicNameRows: number;
  otherRows: number;
  /** Where the long/Shorts split came from. */
  kindSource: "youtube" | "duration";
  /** When YouTube answered, ISO. */
  savedAt: string;
  longRows: number;
  shortRows: number;
  rows: number;
}

export interface FilmTopExport {
  app: string;
  exportVersion: number;
  /** When the file was written, ISO, and the same day as yyyy-mm-dd. */
  exportedAt: string;
  exportedOn: string;
  /** What he typed. */
  query: string;
  /** Every query sent to YouTube, his own first. */
  queries: string[];
  /** Every spelling a result was allowed to match on: the Latin name, then the Arabic ones. */
  names: string[];
  summary: FilmExportSummary;
  /** The summary lines as the screen shows them, in the screen's language. */
  summaryLines: string[];
  /** Anything the file needs to explain about itself. */
  notes: string[];
  /** The query's own language: the two lists the screen opens on. */
  long: FilmExportRow[];
  short: FilmExportRow[];
  /** The Arabic-name expansion of a Latin search, kept apart exactly as the screen keeps it. */
  arabicName: { long: FilmExportRow[]; short: FilmExportRow[] };
  /** Every other language, kept instead of deleted. */
  other: { long: FilmExportRow[]; short: FilmExportRow[] };
}

/** "12:40", or "1:02:03" for a video past the hour. */
export function lengthLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

function exportRow(row: FilmTopRow, rank: number, list: "long" | "short", block: "query" | "arabicName" | "other"): FilmExportRow {
  return {
    rank,
    block,
    list,
    id: row.id,
    url: `https://www.youtube.com/watch?v=${row.id}`,
    title: row.title,
    script: row.script,
    foundBy: row.foundBy,
    channelId: row.channelId,
    channelTitle: row.channelTitle,
    subscribers: row.subs ?? null,
    views: row.views,
    viewsPerDay: row.viewsPerDay,
    likes: row.likes ?? null,
    comments: row.comments ?? null,
    durationSec: row.durationSec,
    length: lengthLabel(row.durationSec),
    publishedAt: row.publishedAt,
    ageDays: row.ageDays,
    kind: row.kind,
    matchedOn: row.matched,
    thumbnail: row.thumbnail,
    tags: row.tags ?? [],
    hashtags: row.hashtags ?? [],
    topics: row.topics ?? [],
    description: row.description ?? "",
  };
}

/** A whole block as export rows, both lists, each numbered from 1. */
function exportBlock(block: FilmTopBlock, kind: "query" | "arabicName" | "other") {
  return {
    long: block.long.map((row, index) => exportRow(row, index + 1, "long", kind)),
    short: block.short.map((row, index) => exportRow(row, index + 1, "short", kind)),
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
 * `microfilm-keywords-the-gorge-2025-2026-12-20.json`. A query written only in Arabic has
 * no filename-safe words, so it keeps a short code instead of a name.
 */
export function filmExportFileName(query: string, at: Date = new Date()): string {
  const words = (query.toLowerCase().match(/[a-z0-9]+/g) ?? []).slice(0, 8);
  const slug = words.join("-").slice(0, 60).replace(/^-+|-+$/g, "");
  return `microfilm-keywords-${slug || `film-${shortCode(query)}`}-${localDate(at)}.json`;
}

/**
 * The whole answer as one object.
 *
 * `summaryLines` and `notes` are built by the screen, because they are copy in his
 * language; everything else comes straight from the answer the route returned.
 */
export function buildFilmTopExport(
  result: FilmTopResult,
  opts: { exportedAt?: Date; summaryLines?: string[]; notes?: string[] } = {},
): FilmTopExport {
  const at = opts.exportedAt ?? new Date();
  const main = exportBlock({ long: result.long, short: result.short, total: result.matched }, "query");
  const arabicName = exportBlock(result.arabicName, "arabicName");
  const other = exportBlock(result.other, "other");
  const longRows = main.long.length + arabicName.long.length + other.long.length;
  const shortRows = main.short.length + arabicName.short.length + other.short.length;
  return {
    app: "Microfilm Dashboard",
    exportVersion: 2,
    exportedAt: at.toISOString(),
    exportedOn: localDate(at),
    query: result.query,
    queries: result.queries,
    names: result.names,
    summary: {
      lang: result.lang,
      found: result.matched,
      unique: result.unique,
      considered: result.considered,
      matchedBy: result.matchedBy,
      withoutName: result.withoutName,
      queryRows: main.long.length + main.short.length,
      arabicNameRows: arabicName.long.length + arabicName.short.length,
      otherRows: other.long.length + other.short.length,
      kindSource: result.kindSource,
      savedAt: result.savedAt,
      longRows,
      shortRows,
      rows: longRows + shortRows,
    },
    summaryLines: opts.summaryLines ?? [],
    notes: opts.notes ?? [],
    long: main.long,
    short: main.short,
    arabicName,
    other,
  };
}

/** The file as text: pretty-printed, with the Arabic left as Arabic, and a closing newline. */
export function filmTopExportText(payload: FilmTopExport): string {
  return `${JSON.stringify(payload, null, 2)}\n`;
}
