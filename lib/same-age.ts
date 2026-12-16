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
  /** What the numbers mean, read against the other uploads at the same day. */
  reading: Reading;
}

/**
 * The one-line reading of a row.
 *
 * Two things go wrong with a new upload and they have different cures, which is the whole
 * reason this line exists: if people who see it click, the video is fine and needs reach;
 * if it reaches plenty of people and they do not click, the title and the thumbnail are
 * the problem. Telling those apart on day one is worth more than any total.
 */
export type ReadingKind =
  /** The second signal is at or above the others, views below: it pleases who sees it. */
  | "distribution"
  /** Views at or above the others, clicks below: it is being shown and not clicked. */
  | "packaging"
  /** Views at or above the others, share watched below: they arrive and leave early. */
  | "retention"
  /** Not below the others on either: nothing to do. */
  | "fine"
  /** Below the others on both: not reaching people, and not holding the ones it reaches. */
  | "weak"
  /** Views below the others with nothing else to explain why. */
  | "below"
  /** No finished day to read yet. */
  | "too_early"
  /** A day exists but there are not enough neighbours, or no number to read at all. */
  | "not_enough";

/**
 * What the reading was made from, so the sentence can only claim what the data supports.
 *
 * The reach report supplies the click rate and it arrives days late, so a reading that
 * waited for it would abstain on exactly the newest rows he cares about. Views and share
 * watched come from Analytics and are nearly always there, so they carry the reading when
 * the click rate has not landed, and the wording says which of the two it used.
 */
export type ReadingBasis =
  /** Views and click rate. The full reading, including the title verdict. */
  | "both"
  /** Views and share watched: no click rate for that day, so no title verdict. */
  | "noCtr"
  /** Views alone. */
  | "views";

export interface Reading {
  kind: ReadingKind;
  basis: ReadingBasis;
  /** The age the reading was made at. Null when there was nothing to read. */
  age: AgeDay | null;
  /** How many other uploads the comparison used. */
  peers: number;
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
  /**
   * What the reach report actually covered. The panel says this out loud when a click rate
   * is missing, so a dash reads as "the report has not got there yet" instead of a bug.
   */
  reach: { state: string; from: string | null; to: string | null } | null;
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
 * A comparison has to tolerate noise.
 *
 * A side counts as "below the others" only when it is at least this far under the median.
 * Without a margin, 4.6% against 4.5% would be announced as a thumbnail problem, and a
 * line that fires on noise teaches him to ignore it.
 */
export const READING_MARGIN = 0.1;
/** Two other uploads is the fewest a median means anything from. */
export const READING_MIN_PEERS = 2;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * The newest day this row has a finished answer for, and whether the rest are days that
 * have not happened yet rather than days YouTube has not reported.
 */
function lastFinishedAge(row: SameAgeRow): { age: AgeDay | null; sawFutureDay: boolean } {
  let age: AgeDay | null = null;
  let sawFutureDay = false;
  for (const candidate of SAME_AGE_DAYS) {
    const cell = row.cells[candidate];
    if (cell.state === "ok") age = candidate;
    else if (cell.state === "too_young") sawFutureDay = true;
  }
  return { age, sawFutureDay };
}

/** A side counts as low only when it is at least the margin under the median. */
const isLow = (value: number, med: number): boolean => med > 0 && value < med * (1 - READING_MARGIN);

/**
 * One row's reading, taken at the newest day that row has a finished answer for and
 * compared only with the uploads that also have a finished answer for that same day.
 *
 * Nothing here is a fixed number: the yardstick is the median of his own other uploads at
 * the same age. A table of one has nothing to compare against, so it abstains instead of
 * inventing a target.
 *
 * The click rate is used when it is there. When it is not (the reach report arrives days
 * late), the share watched takes its place, and the reading says so rather than calling a
 * title problem it cannot see. Only when neither is available does it fall back to views
 * alone, and then it states the fact without claiming a cause.
 */
export function readRow(row: SameAgeRow, all: SameAgeRow[]): Reading {
  const { age, sawFutureDay } = lastFinishedAge(row);
  // «لسه بدري» while any of the three days has not happened yet; «مش كفاية أرقام» only when
  // every day has passed and YouTube still has not reported one.
  if (age === null) {
    return { kind: sawFutureDay ? "too_early" : "not_enough", basis: "views", age: null, peers: 0 };
  }

  const cell = row.cells[age];
  if (cell.views === null) return { kind: "not_enough", basis: "views", age, peers: 0 };

  // Only uploads with the same finished day and a views number can form the yardstick.
  const peers = all.filter((other) => {
    if (other.videoId === row.videoId) return false;
    const c = other.cells[age];
    return c.state === "ok" && c.views !== null;
  });
  if (peers.length < READING_MIN_PEERS) {
    return { kind: "not_enough", basis: "views", age, peers: peers.length };
  }

  const viewsLow = isLow(cell.views, median(peers.map((p) => p.cells[age].views as number)));

  // Click rate first: it is the only signal that can support a title verdict.
  const ctrPeers = peers.filter((p) => p.cells[age].ctr !== null);
  if (cell.ctr !== null && ctrPeers.length >= READING_MIN_PEERS) {
    const ctrLow = isLow(cell.ctr, median(ctrPeers.map((p) => p.cells[age].ctr as number)));
    const basis: ReadingBasis = "both";
    if (viewsLow && ctrLow) return { kind: "weak", basis, age, peers: peers.length };
    if (viewsLow) return { kind: "distribution", basis, age, peers: peers.length };
    if (ctrLow) return { kind: "packaging", basis, age, peers: peers.length };
    return { kind: "fine", basis, age, peers: peers.length };
  }

  // No click rate for that day: share watched answers whether the video holds people.
  const pctPeers = peers.filter((p) => p.cells[age].avgViewPct !== null);
  if (cell.avgViewPct !== null && pctPeers.length >= READING_MIN_PEERS) {
    const pctLow = isLow(cell.avgViewPct, median(pctPeers.map((p) => p.cells[age].avgViewPct as number)));
    const basis: ReadingBasis = "noCtr";
    if (viewsLow && pctLow) return { kind: "weak", basis, age, peers: peers.length };
    if (viewsLow) return { kind: "distribution", basis, age, peers: peers.length };
    if (pctLow) return { kind: "retention", basis, age, peers: peers.length };
    return { kind: "fine", basis, age, peers: peers.length };
  }

  // Views alone: say the fact, do not claim the cause.
  return { kind: viewsLow ? "below" : "fine", basis: "views", age, peers: peers.length };
}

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
  /** What the reach report covered, so a missing click rate can explain itself. */
  reachInfo?: { state: string; from: string | null; to: string | null } | null;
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
      // Filled in below, once every row exists: a reading needs the neighbours.
      reading: { kind: "too_early", basis: "views", age: null, peers: 0 },
    };
  });

  // The readings are computed after the loop because each one is measured against the
  // other rows at the same age, not against a number written down in advance.
  for (const row of rows) row.reading = readRow(row, rows);

  return {
    mock: input.mock === true,
    ages: [...SAME_AGE_DAYS],
    rows,
    asOf: input.asOf,
    lastDataDay,
    ctrComplete: !sawViewsWithoutCtr,
    reach: input.reachInfo ?? null,
    warnings: input.warnings ?? [],
  };
}
