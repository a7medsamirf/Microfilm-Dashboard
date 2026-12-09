/**
 * الشكل اللي كل الصفحات بتقرا منه.
 *
 * One shape for the whole dashboard. Every field is filled from a live source:
 * YouTube Analytics (numbers, videos, log days), the trending search (topics),
 * his own tracked channels (competitors) and the automatic daily log.
 */

/** Where the numbers came from. Analytics is the only source left. */
export type Source = "analytics" | "none";

export interface ChannelMetrics {
  subscribers: number | null;
  views28: number | null;
  hours28: number | null;
  /** Long-form-only watch hours, last 28 days (Shorts feed excluded). */
  hoursLong28?: number | null;
  views48: number | null;
  shortsViews: number | null;
  longViews: number | null;
  longCtr: number | null;
  updatedAt: string | null;
}

export type ThresholdKey =
  | "subs_full"
  | "hours_12m"
  | "pace_28"
  | "early_access"
  | "projection"
  | "other";

export interface ThresholdRow {
  key: ThresholdKey;
  labelAr: string;
  labelEn: string;
  current: number | null;
  required: number | null;
  ratio: number | null;
}

export type DemandLevel =
  | "very_high"
  | "high"
  | "medium"
  | "steady"
  | "low"
  | "unknown";

export interface TopicRow {
  title: string;
  demandRaw: string;
  demandLevel: DemandLevel;
  reason: string;
  formatRaw: string;
  /** The trending video this topic was taken from, so the card can open it. */
  videoId?: string;
  /** Its YouTube thumbnail URL; the card falls back to ytimg by id. */
  thumbnail?: string;
}

export interface VideoRow {
  title: string;
  kind: "short" | "long" | "other";
  views: number | null;
  note: string;
}

/** One row of the competitor table: a channel he tracks, plus his own channel. */
export interface CompetitorTableRow {
  name: string;
  subscribers: number | null;
  /** Subscribers divided by his own. */
  ratio: number | null;
  note: string;
  self: boolean;
}

/** One day in the numbers log. `views28`/`hours28` hold that day's own numbers. */
export interface LogRow {
  date: string;
  dateISO: string | null;
  views28: number | null;
  hours28: number | null;
  hoursLong28: number | null;
  subscribers: number | null;
  views48: number | null;
  shortsViews: number | null;
  longViews: number | null;
  longCtr: number | null;
}

export interface DashboardData {
  metrics: ChannelMetrics;
  thresholds: ThresholdRow[];
  topics: TopicRow[];
  videos: VideoRow[];
  competitors: CompetitorTableRow[];
  log: LogRow[];
  notes: string[];
  meta: {
    source: Source;
    fetchedAt: string;
  };
}

/** Nothing known yet: the shape the pages fall back to when no channel answered. */
export function emptyData(): DashboardData {
  return {
    metrics: {
      subscribers: null,
      views28: null,
      hours28: null,
      views48: null,
      shortsViews: null,
      longViews: null,
      longCtr: null,
      updatedAt: null,
    },
    thresholds: [],
    topics: [],
    videos: [],
    competitors: [],
    log: [],
    notes: [],
    meta: { source: "none", fetchedAt: new Date().toISOString() },
  };
}
