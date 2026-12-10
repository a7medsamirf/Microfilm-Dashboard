/**
 * Competitor DNA: what the videos that broke out on a channel have in common.
 *
 * A "breakout" is a video with at least twice the channel's own median views (and at
 * least 1,000 views, so a channel with three views does not produce a "winner"). Every
 * pattern below is measured on those videos only, and a channel with too few uploads or
 * too few breakouts is reported as too thin instead of being summarised from noise.
 *
 * Publish time and day are read in Cairo time, the audience's clock.
 *
 * Pure functions only.
 */

import { ageDays, median } from "./vidiq";

export interface DnaVideo {
  id: string;
  title: string;
  views: number;
  publishedAt: string;
  durationSec: number;
  thumbnail?: string;
}

/** A breakout has to beat the channel's own median by this much. */
export const BREAKOUT_MULTIPLE = 2;
/** And it has to be more than a rounding error. */
export const BREAKOUT_MIN_VIEWS = 1000;
/** Fewer uploads than this and the channel median means nothing. */
export const MIN_UPLOADS = 8;
/** Fewer breakouts than this and "the pattern" is one video's habit. */
export const MIN_BREAKOUTS = 3;

export interface DnaPatterns {
  uploads: number;
  breakouts: number;
  /** Median views across every upload we read, not only the breakouts. */
  medianViews: number;
  /** True only when there are enough uploads and enough breakouts to summarise. */
  enough: boolean;
  tooFewUploads: boolean;
  tooFewBreakouts: boolean;
  /** Median length of the breakouts, in minutes. */
  medianMinutes: number;
  /** Share of the breakouts that are Shorts. */
  shortShare: number;
  /** Median publish hour in Cairo (0-23). */
  hour: number;
  /** Share of the breakouts published inside the same three hours. */
  hourShare: number;
  /** The weekday most of the breakouts went out on (0 = Sunday), or null. */
  day: number | null;
  /** Share of the breakouts on that weekday. */
  dayShare: number;
  /** Median title length in characters. */
  titleLen: number;
  /** Share of the breakouts with a number in the title. */
  numberShare: number;
  /** Share of the breakouts with a separator (| - : —) in the title. */
  sepShare: number;
  /** Share of the breakouts whose title carries a recap hook word. */
  hookShare: number;
  /** The film genre most of the breakouts belong to, or null when no title names one. */
  genre: string | null;
  genreShare: number;
}

const CAIRO = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  weekday: "short",
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The Cairo wall-clock hour and weekday of an ISO timestamp. */
export function cairoWhen(iso: string): { hour: number; day: number } {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return { hour: 0, day: 0 };
  const parts = CAIRO.formatToParts(at);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0") % 24;
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "";
  const day = WEEKDAYS.indexOf(weekday);
  return { hour: Number.isFinite(hour) ? hour : 0, day: day >= 0 ? day : 0 };
}

const HOOKS = ["ملخص", "شرح", "نهاية", "قصة", "النهاية", "كامل"];

/**
 * Genre from the words in the title. YouTube's own topic list is not used: it says
 * "Film" for every video in this niche, so it cannot separate horror from drama.
 */
const GENRES: Array<{ key: string; words: string[] }> = [
  { key: "horror", words: ["رعب", "مرعب", "horror", "scary", "terror"] },
  { key: "action", words: ["اكشن", "أكشن", "action", "fight", "قتال"] },
  { key: "comedy", words: ["كوميدي", "كوميديا", "comedy", "funny", "ضحك"] },
  { key: "drama", words: ["دراما", "drama", "درامي"] },
  { key: "scifi", words: ["خيال علمي", "sci-fi", "scifi", "فضاء", "space", "future"] },
  { key: "crime", words: ["جريمة", "قاتل", "crime", "murder", "serial", "mafia", "عصابة"] },
  { key: "animation", words: ["انيميشن", "أنيميشن", "animation", "animated", "كرتون", "cartoon"] },
  { key: "romance", words: ["رومانسي", "رومانسية", "romance", "love"] },
  { key: "thriller", words: ["اثارة", "إثارة", "thriller", "suspense", "تشويق"] },
];

/** The genre a title names, or null when it names none. */
export function genreOf(title: string): string | null {
  const text = title.toLowerCase();
  for (const genre of GENRES) {
    if (genre.words.some((word) => text.includes(word))) return genre.key;
  }
  return null;
}

/** Is this video a breakout against the channel's own median? */
export function isBreakout(views: number, channelMedianViews: number): boolean {
  if (!Number.isFinite(views) || views < BREAKOUT_MIN_VIEWS) return false;
  if (!(channelMedianViews > 0)) return false;
  return views >= channelMedianViews * BREAKOUT_MULTIPLE;
}

/** The breakouts of one channel, and the median they were measured against. */
export function findBreakouts(videos: DnaVideo[]): { breakouts: DnaVideo[]; medianViews: number } {
  const medianViews = Math.round(median(videos.map((video) => video.views)));
  const breakouts = videos
    .filter((video) => isBreakout(video.views, medianViews))
    .sort((a, b) => b.views - a.views);
  return { breakouts, medianViews };
}

function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

/** The mode of a list, with its share of the list. */
function mode(values: number[]): { value: number | null; share: number } {
  if (values.length === 0) return { value: null, share: 0 };
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = values[0];
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return { value: best, share: bestCount / values.length };
}

/** Everything the DNA card shows for one channel. */
export function analyzeDna(videos: DnaVideo[]): DnaPatterns {
  const { breakouts, medianViews } = findBreakouts(videos);
  const enough = videos.length >= MIN_UPLOADS && breakouts.length >= MIN_BREAKOUTS;
  const base: DnaPatterns = {
    uploads: videos.length,
    breakouts: breakouts.length,
    medianViews,
    enough,
    tooFewUploads: videos.length < MIN_UPLOADS,
    tooFewBreakouts: videos.length >= MIN_UPLOADS && breakouts.length < MIN_BREAKOUTS,
    medianMinutes: 0,
    shortShare: 0,
    hour: 0,
    hourShare: 0,
    day: null,
    dayShare: 0,
    titleLen: 0,
    numberShare: 0,
    sepShare: 0,
    hookShare: 0,
    genre: null,
    genreShare: 0,
  };
  if (breakouts.length === 0) return base;

  const minutes = breakouts.map((video) => Math.max(1, Math.round(video.durationSec / 60)));
  const hours = breakouts.map((video) => cairoWhen(video.publishedAt).hour);
  const days = breakouts.map((video) => cairoWhen(video.publishedAt).day);
  const titles = breakouts.map((video) => video.title.trim());

  // The busiest three-hour window, so "he publishes at 21:00" is not one video's accident.
  const windows = hours.map((hour) => {
    const inWindow = hours.filter((other) => {
      const diff = (other - hour + 24) % 24;
      return diff <= 2;
    }).length;
    return { hour, count: inWindow };
  });
  const bestWindow = windows.sort((a, b) => b.count - a.count || a.hour - b.hour)[0];
  const dayMode = mode(days);
  const genres = breakouts.map((video) => genreOf(video.title)).filter((value): value is string => Boolean(value));
  const genreMode = mode(genres.length ? genres.map((genre) => GENRES.findIndex((row) => row.key === genre)) : []);

  return {
    ...base,
    medianMinutes: Math.round(median(minutes)),
    shortShare: share(breakouts.filter((video) => video.durationSec > 0 && video.durationSec <= 180).length, breakouts.length),
    hour: bestWindow?.hour ?? 0,
    hourShare: share(bestWindow?.count ?? 0, breakouts.length),
    day: dayMode.value,
    dayShare: dayMode.share,
    titleLen: Math.round(median(titles.map((title) => title.length))),
    numberShare: share(titles.filter((title) => /\d/.test(title)).length, titles.length),
    sepShare: share(titles.filter((title) => /[|–—:-]/.test(title)).length, titles.length),
    hookShare: share(titles.filter((title) => HOOKS.some((hook) => title.includes(hook))).length, titles.length),
    genre: genreMode.value === null ? null : (GENRES[genreMode.value]?.key ?? null),
    genreShare: genreMode.value === null ? 0 : genreMode.share,
  };
}

/** Breakout videos of a channel with the numbers a row needs. */
export function breakoutRows(videos: DnaVideo[], now = Date.now()) {
  const { breakouts, medianViews } = findBreakouts(videos);
  return breakouts.slice(0, 5).map((video) => ({
    id: video.id,
    title: video.title,
    thumbnail: video.thumbnail,
    views: video.views,
    multiple: medianViews > 0 ? Math.round((video.views / medianViews) * 10) / 10 : 0,
    ageDays: Math.round(ageDays(video.publishedAt, now)),
    minutes: Math.max(1, Math.round(video.durationSec / 60)),
  }));
}
