/**
 * نفس العمر: آخر الفيديوهات جنب بعض عند نفس العمر.
 *
 * His morning report answers one question that nothing else on the dashboard answered:
 * how is this upload doing against the last few, at the same point in its life. A 28-day
 * total mixes a video that is three days old with one that is three weeks old, and the
 * first-48-hours card compares views per day against a channel median instead of putting
 * the uploads side by side.
 *
 * What this builds: one row per upload, one column per age (day 1, day 2, day 3), and in
 * each cell the numbers for that single day — views, thumbnail impressions, CTR, average
 * view duration and share of the video watched.
 *
 * Two things it deliberately does not do:
 *
 *  - It never shows a zero for a day that has not happened. A video that is 30 hours old
 *    has no day 2 yet, so the cell says so. A zero would read as "nobody watched".
 *  - It never averages or sums the per-day averages. `averageViewDuration` and
 *    `averageViewPercentage` are per-day numbers: adding them is meaningless, so each cell
 *    is that day's own answer and the only total in the row is views.
 *
 * Day N is the Nth Pacific-Time calendar day after the publish day, because that is how
 * Analytics counts. That makes a day-1 number depend on the hour he published: a video up
 * at 10:00 gets most of a day, one up at 23:00 gets an hour. The publish hour (Cairo) is
 * part of the row so the comparison can be read for what it is, and the panel says so.
 */
import { addDays, cairoClock, dayDiff, ptDay } from "./pt";

/** The ages the table shows. Day 1 is the publish day itself. */
export const SAME_AGE_DAYS = [1, 2, 3] as const;
export type AgeDay = (typeof SAME_AGE_DAYS)[number];

/**
 * ok       — Analytics answered for that day.
 * too_young — the calendar has not reached that day yet.
 * not_yet   — the day has passed but Analytics has no row for it (its 48-72 hour lag).
 */
export type CellState = "ok" | "too_young" | "not_yet";

export interface AgeCell {
  state: CellState;
  views: number | null;
  impressions: number | null;
  /** Percent: 4.6 means 4.6%. Null when the reach report has no row for that day. */
  ctr: number | null;
  avgViewSec: number | null;
  avgViewPct: number | null;
}

export interface SameAgeVideo {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail?: string;
  durationSec?: number;
}

/** One row of the Analytics `video,day` report. */
export interface AnalyticsVideoDay {
  videoId: string;
  /** YYYY-MM-DD, Pacific Time, as Analytics returned it. */
  day: string;
  views: number;
  avgViewSec: number;
  avgViewPct: number;
}

/** One row of the reach report, per video per day. */
export interface ReachVideoDay {
  videoId: string;
  date: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface SameAgeRow {
  videoId: string;
  title: string;
  publishedAt: string;
  /** Publish time in Cairo, "HH:MM", so a partial day-1 is visible as one. */
  publishedLocal: string;
  /** Hours since it went up, for orientation. */
  hoursSince: number;
  cells: Record<AgeDay, AgeCell>;
  /** Views across the ages the table could see. Averages are not summed: see the note above. */
  viewsSoFar: number;
}

export interface SameAgeTable {
  /** True only in local development: the numbers are fixtures, and the panel says so. */
  mock: boolean;
  ages: AgeDay[];
  rows: SameAgeRow[];
  /** The last day Analytics can hold, Pacific Time. */
  asOf: string;
  /** The newest day Analytics actually answered for. Null when it answered for nothing. */
  lastDataDay: string | null;
  /** True when the reach report covered every cell that has views. */
  ctrComplete: boolean;
  warnings: string[];
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;

const emptyCell = (state: CellState): AgeCell => ({
  state,
  views: null,
  impressions: null,
  ctr: null,
  avgViewSec: null,
  avgViewPct: null,
});

const key = (videoId: string, day: string) => `${videoId}|${day}`;

/**
 * The publish day a video's age is counted from.
 *
 * Analytics files a video's first day under the Pacific day it was published, so that is
 * the day the row has to be looked up under. A publish at 02:00 Cairo on the 16th is still
 * the 15th in Pacific Time, and day 1 is the 15th.
 */
export function publishDay(publishedAt: string): string {
  const at = new Date(publishedAt);
  return Number.isNaN(at.getTime()) ? "" : ptDay(at);
}

/** The Pacific day that age `age` falls on, for a video published on `pubDay`. */
export function ageDay(pubDay: string, age: number): string {
  return addDays(pubDay, age - 1);
}

export function buildSameAge(input: {
  videos: SameAgeVideo[];
  analytics: AnalyticsVideoDay[];
  reach: ReachVideoDay[];
  /** The last day Analytics can hold, from `analyticsEnd()`. */
  asOf: string;
  now?: number;
  mock?: boolean;
  warnings?: string[];
}): SameAgeTable {
  const now = input.now ?? Date.now();
  const analyticsByKey = new Map(input.analytics.map((row) => [key(row.videoId, row.day), row]));
  const reachByKey = new Map(input.reach.map((row) => [key(row.videoId, row.date), row]));

  let sawViewsWithoutCtr = false;
  let lastDataDay: string | null = null;

  const rows: SameAgeRow[] = input.videos.map((video) => {
    const pubDay = publishDay(video.publishedAt);
    const published = new Date(video.publishedAt).getTime();
    const hoursSince = Number.isFinite(published) ? Math.max(0, Math.round((now - published) / 3_600_000)) : 0;
    const cells = {} as Record<AgeDay, AgeCell>;
    let viewsSoFar = 0;

    for (const age of SAME_AGE_DAYS) {
      // No usable publish date: nothing to compare, and saying so beats a row of zeros.
      if (!pubDay) {
        cells[age] = emptyCell("not_yet");
        continue;
      }
      const date = ageDay(pubDay, age);

      // The calendar has not reached this day yet.
      if (dayDiff(input.asOf, date) > 0) {
        cells[age] = emptyCell("too_young");
        continue;
      }

      const analytics = analyticsByKey.get(key(video.id, date));
      if (!analytics) {
        cells[age] = emptyCell("not_yet");
        continue;
      }

      if (!lastDataDay || date > lastDataDay) lastDataDay = date;
      viewsSoFar += analytics.views;

      const reach = reachByKey.get(key(video.id, date));
      if (analytics.views > 0 && !reach) sawViewsWithoutCtr = true;

      cells[age] = {
        state: "ok",
        views: Math.round(analytics.views),
        impressions: reach ? Math.round(reach.impressions) : null,
        ctr: reach && reach.impressions > 0 ? round2(reach.ctr) : null,
        avgViewSec: analytics.avgViewSec > 0 ? Math.round(analytics.avgViewSec) : null,
        avgViewPct: analytics.avgViewPct > 0 ? round1(analytics.avgViewPct) : null,
      };
    }

    return {
      videoId: video.id,
      title: video.title,
      publishedAt: video.publishedAt,
      publishedLocal: cairoClock(video.publishedAt),
      hoursSince,
      cells,
      viewsSoFar,
    };
  });

  return {
    mock: input.mock === true,
    ages: [...SAME_AGE_DAYS],
    rows,
    asOf: input.asOf,
    lastDataDay,
    ctrComplete: !sawViewsWithoutCtr,
    warnings: input.warnings ?? [],
  };
}
