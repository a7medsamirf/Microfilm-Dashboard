/**
 * الصفحة الرئيسية: مفيش شيت، مفيش نسخة محفوظة.
 *
 * Four live sources, and the page says which one answered for each block:
 *   1. YouTube Analytics for the channel picked in the header — every number, the
 *      audience, the videos and the log days (lib/analytics.ts).
 *   2. The trending search (the same one the ideas page uses) for «مواضيع النهارده».
 *      When YouTube cannot answer, the section says so and shows nothing else.
 *   3. The channels he added himself (lib/competitors.ts) for the competitors table.
 *   4. The automatic daily log (lib/log-store.ts), written from the days Analytics
 *      returned, so the history builds itself instead of being typed.
 *
 * When Analytics cannot answer for the active channel, the page shows the empty
 * state and never another channel's numbers.
 */
import { getAnalyticsCore, type AnalyticsFailure } from "@/lib/analytics";
import { EMPTY_AUDIENCE, type AudienceData } from "@/lib/audience";
import { buildCompetitorRows, readTracked } from "@/lib/competitors";
import { recordLogDays, type LogDay, type LogEntry } from "@/lib/log-store";
import { resolveOwnChannel } from "@/lib/own-channel";
import type { StoreKind } from "@/lib/store";
import { emptyData, type CompetitorTableRow, type DashboardData, type DemandLevel, type LogRow, type TopicRow } from "@/lib/types";
import { ideasFromTrending, type IdeaCard } from "@/lib/vidiq";
import { getTrendingNicheDetailed, ytConfigured } from "@/lib/youtube";

export type HomeKind = "analytics" | "empty";

/** Why the home page has nothing to show. */
export type HomeEmptyReason = AnalyticsFailure | "no_channel";

export interface HomeChannel {
  id: string;
  title: string;
}

/** Where «مواضيع النهارده» came from on this render. */
export interface TopicsStatus {
  kind: "api" | "no_key" | "error" | "empty";
  /** How many trending videos the list was built from. */
  videos: number;
  /** Google's own error code, when part of the search failed. */
  detail?: string;
}

export interface HomePayload {
  kind: HomeKind;
  channel: HomeChannel | null;
  data: DashboardData | null;
  audience: AudienceData | null;
  topics: TopicsStatus;
  /** Why the empty state is empty, so it can say it plainly. */
  reason: HomeEmptyReason | null;
}

/* ------------------------------------------------------------------ log */

function logRows(entries: LogEntry[]): LogRow[] {
  return entries.map((entry, index) => ({
    date: entry.date,
    dateISO: entry.date,
    views28: entry.views,
    hours28: entry.hours,
    hoursLong28: entry.hoursLong,
    subscribers: entry.subscribers,
    // The last 48 hours as of that day: the day itself plus the one before it.
    views48: entry.views + (entries[index - 1]?.views ?? 0),
    shortsViews: null,
    longViews: null,
    longCtr: null,
  }));
}

function logNote(store: StoreKind, days: number): string {
  const count = days === 1 ? "يوم واحد" : `${days} يوم`;
  if (store === "kv") {
    return `سجل الأرقام بيتكتب لوحده مرة كل يوم في المخزن المشترك (KV)، وفيه دلوقتي ${count}.`;
  }
  if (store === "file") {
    return `سجل الأرقام بيتكتب لوحده مرة كل يوم في ملف على السيرفر (data/store)، وفيه دلوقتي ${count}.`;
  }
  return `المخزن المشترك مش متظبط والسيرفر مش قادر يكتب ملف، فسجل الأرقام في ذاكرة السيرفر بس وممكن يضيع مع أول restart — فيه دلوقتي ${count}. وصّل Upstash عشان يثبت.`;
}

/** Records what Analytics returned and renders the log it now holds. */
async function withLog(channelId: string, days: LogDay[], data: DashboardData): Promise<DashboardData> {
  const recorded = await recordLogDays(channelId, days);
  return {
    ...data,
    log: logRows(recorded.entries),
    notes: [...data.notes, logNote(recorded.store, recorded.entries.length)],
  };
}

/* ------------------------------------------------------------------ topics */

const DEMAND_LEVEL: Record<IdeaCard["demand"], DemandLevel> = {
  very_high: "very_high",
  high: "high",
  medium: "medium",
};

const FORMAT_RAW: Record<IdeaCard["format"], string> = {
  short: "شورت",
  long: "فيديو كامل",
  both: "شورت + فيديو",
};

function topicsFromIdeas(ideas: IdeaCard[]): TopicRow[] {
  return ideas.map((idea) => ({
    title: idea.movie || idea.title,
    demandRaw: idea.demand,
    demandLevel: DEMAND_LEVEL[idea.demand] ?? "unknown",
    reason: idea.reason,
    formatRaw: FORMAT_RAW[idea.format] ?? "",
    // The video the topic came from: the card opens it and shows its thumbnail.
    videoId: idea.id,
    thumbnail: idea.thumbnail,
  }));
}

/**
 * «مواضيع النهارده» from the trending search the ideas page already runs.
 * No stored list is ever shown in its place: a failed search means an empty section
 * that says why.
 */
async function loadTopics(): Promise<{ rows: TopicRow[]; status: TopicsStatus }> {
  if (!ytConfigured()) return { rows: [], status: { kind: "no_key", videos: 0 } };
  const { bundles, error } = await getTrendingNicheDetailed();
  const videos = bundles.reduce((sum, bundle) => sum + bundle.videos.length, 0);
  if (error && videos === 0) return { rows: [], status: { kind: "error", videos: 0, detail: error.code } };
  const ideas = ideasFromTrending(bundles, 9);
  if (ideas.length === 0) return { rows: [], status: { kind: "empty", videos } };
  return {
    rows: topicsFromIdeas(ideas),
    status: { kind: "api", videos, ...(error ? { detail: error.code } : {}) },
  };
}

/* ------------------------------------------------------------------ competitors */

/** The table: his own channel first, then every channel on his list. */
async function loadCompetitors(channel: HomeChannel, ownSubscribers: number | null): Promise<CompetitorTableRow[]> {
  const { channels } = await readTracked();
  const tracked = await buildCompetitorRows(channels);
  const rows: CompetitorTableRow[] = [];
  if (ownSubscribers !== null) {
    rows.push({
      name: channel.title || channel.id,
      subscribers: ownSubscribers,
      ratio: 1,
      note: "",
      self: true,
    });
  }
  for (const row of tracked) {
    rows.push({
      name: row.channel.title || row.channel.id,
      subscribers: row.subscribers,
      ratio: row.subscribers !== null && ownSubscribers ? row.subscribers / ownSubscribers : null,
      note: "",
      self: false,
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ entry */

async function activeChannel(): Promise<HomeChannel | null> {
  try {
    const own = await resolveOwnChannel();
    if (!own?.id) return null;
    return { id: own.id, title: own.title };
  } catch {
    return null;
  }
}

/** The numbers-only dashboard, for the pages that do not show topics or competitors. */
export async function getDashboard(): Promise<DashboardData> {
  const channel = await activeChannel();
  if (!channel) return emptyData();

  const { core } = await getAnalyticsCore(channel);
  if (!core) return emptyData();

  const data: DashboardData = {
    metrics: core.metrics,
    thresholds: core.thresholds,
    topics: [],
    videos: core.videos,
    competitors: [],
    log: [],
    notes: [...core.notes],
    meta: { source: "analytics", fetchedAt: new Date().toISOString() },
  };
  return withLog(channel.id, core.days, data);
}

/** What the home page should show right now. */
export async function getHomePayload(): Promise<HomePayload> {
  const channel = await activeChannel();
  if (!channel) {
    return {
      kind: "empty",
      channel: null,
      data: null,
      audience: null,
      topics: { kind: "no_key", videos: 0 },
      reason: "no_channel",
    };
  }

  const { core, reason } = await getAnalyticsCore(channel);
  if (!core) {
    return {
      kind: "empty",
      channel,
      data: null,
      audience: EMPTY_AUDIENCE,
      topics: { kind: "no_key", videos: 0 },
      reason: reason ?? "no_data",
    };
  }

  const [{ rows: topics, status }, competitors] = await Promise.all([
    loadTopics(),
    loadCompetitors(channel, core.metrics.subscribers),
  ]);

  const base: DashboardData = {
    metrics: core.metrics,
    thresholds: core.thresholds,
    topics,
    videos: core.videos,
    competitors,
    log: [],
    notes: [...core.notes],
    meta: { source: "analytics", fetchedAt: new Date().toISOString() },
  };
  const data = await withLog(channel.id, core.days, base);

  return {
    kind: "analytics",
    channel: { id: channel.id, title: core.title || channel.title },
    data,
    audience: core.audience,
    topics: status,
    reason: null,
  };
}
