/**
 * The three derived answers the dashboard was missing:
 *  - what to do today (three moves, each from one number),
 *  - the first-30-seconds score of every video (worst first),
 *  - Shorts against long-form, and the publishing slots that worked.
 *
 * Server-side only, read-only. Every number comes from the same Analytics API the studio
 * page uses; nothing here is estimated or typed in.
 */
import { getSession, googleConfig, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { getRetention } from "@/lib/studio";
import { loadVideoStats, mockVideoStats, type VideoStatRow } from "@/lib/video-table";
import { demoWithoutSession } from "@/lib/access";

const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
const round1 = (v: number) => Math.round(v * 10) / 10;

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

interface Report {
  columnHeaders?: { name: string }[];
  rows?: (string | number)[][];
  error?: { message?: string };
}

async function query(token: string, params: Record<string, string>): Promise<Record<string, string | number>[]> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${qs}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Report;
  if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
  const names = (json.columnHeaders ?? []).map((c) => c.name);
  return (json.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i], v])));
}

function windowOf(days: number) {
  const end = addDays(new Date(), -1);
  return { startDate: dayStr(addDays(end, -(days - 1))), endDate: dayStr(end) };
}

// ---------- 1) what to do today ----------

export interface Move {
  kind: "thumbnail" | "push" | "keyword";
  href: string;
  videoId?: string;
  videoTitle?: string;
  /** thumbnail move */
  ctr?: number;
  channelCtr?: number;
  impressions?: number;
  /** push move */
  avgViewPct?: number;
  views?: number;
  medianViews?: number;
  /** keyword move */
  term?: string;
  termViews?: number;
  termGrowth?: number;
}

export interface SlotRow {
  /** 0 = Sunday … 6 = Saturday, or 0-23 for hours. Cairo local time. */
  key: number;
  videos: number;
  avgViewsPerDay: number;
}

export interface PublishInsight {
  videos: number;
  days: SlotRow[];
  hours: SlotRow[];
  bestDay: SlotRow | null;
  bestHour: SlotRow | null;
}

export interface ActionsData {
  mock: boolean;
  period: { days: number; start: string; end: string };
  moves: Move[];
  publish: PublishInsight;
  warnings: string[];
}

/** Five minutes of memory per read: the dashboard asks for the same panel more than once. */
const MEMO = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, run: () => Promise<T>): Promise<T> {
  const hit = MEMO.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await run();
  MEMO.set(key, { at: Date.now(), value });
  return value;
}
const TTL = 5 * 60_000;

const CAIRO = "Africa/Cairo";
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Publish weekday and hour in Cairo, from the video's UTC publish time. */
function cairoSlot(publishedAt: string | null): { weekday: number; hour: number } | null {
  if (!publishedAt) return null;
  const date = new Date(publishedAt);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO,
    weekday: "short",
    hour: "numeric",
    hour12: false,
  }).formatToParts(date);
  const weekday = WEEKDAY_INDEX[parts.find((p) => p.type === "weekday")?.value ?? ""] ?? -1;
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "-1");
  if (weekday < 0 || hour < 0 || hour > 23) return null;
  return { weekday, hour };
}

function publishFromRows(rows: VideoStatRow[]): PublishInsight {
  const perDay: { weekday: number; hour: number; perDay: number }[] = [];
  for (const row of rows) {
    const slot = cairoSlot(row.publishedAt);
    if (!slot) continue;
    const ageDays = row.publishedAt
      ? Math.max(1, Math.round((Date.now() - new Date(row.publishedAt).getTime()) / 86400_000))
      : 1;
    const lifetime = row.lifetimeViews ?? row.views;
    if (lifetime <= 0) continue;
    perDay.push({ ...slot, perDay: lifetime / ageDays });
  }

  const group = (keyOf: (v: { weekday: number; hour: number }) => number): SlotRow[] => {
    const map = new Map<number, number[]>();
    for (const item of perDay) {
      const key = keyOf(item);
      map.set(key, [...(map.get(key) ?? []), item.perDay]);
    }
    return [...map.entries()]
      .map(([key, values]) => ({
        key,
        videos: values.length,
        avgViewsPerDay: round1(values.reduce((s, v) => s + v, 0) / values.length),
      }))
      .sort((a, b) => b.avgViewsPerDay - a.avgViewsPerDay);
  };

  const days = group((v) => v.weekday);
  const hours = group((v) => v.hour);
  return {
    videos: perDay.length,
    days,
    hours,
    bestDay: days[0] ?? null,
    bestHour: hours[0] ?? null,
  };
}

/** YouTube search terms: the last 7 days against the 7 before, so "rising" means rising. */
async function risingTerm(
  token: string,
  warnings: string[],
): Promise<{ term: string; views: number; growth: number } | null> {
  const end = addDays(new Date(), -1);
  const recent = { startDate: dayStr(addDays(end, -6)), endDate: dayStr(end) };
  const before = { startDate: dayStr(addDays(end, -13)), endDate: dayStr(addDays(end, -7)) };
  const base = {
    dimensions: "insightTrafficSourceDetail",
    metrics: "views",
    filters: "insightTrafficSourceType==YT_SEARCH",
    sort: "-views",
    maxResults: "25",
  };
  try {
    const [a, b] = await Promise.all([query(token, { ...recent, ...base }), query(token, { ...before, ...base })]);
    const nowMap = new Map(a.map((r) => [String(r.insightTrafficSourceDetail), num(r.views)]));
    const thenMap = new Map(b.map((r) => [String(r.insightTrafficSourceDetail), num(r.views)]));
    let best: { term: string; views: number; growth: number } | null = null;
    for (const [term, views] of nowMap) {
      if (!term || term === "(not set)" || views < 2) continue;
      const growth = views - (thenMap.get(term) ?? 0);
      if (!best || growth > best.growth) best = { term, views, growth };
    }
    return best;
  } catch (e) {
    warnings.push(`search: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

export async function loadActions(token: string, days: number): Promise<ActionsData> {
  const warnings: string[] = [];
  const stats = await loadVideoStats(token, days);
  warnings.push(...stats.warnings);
  const rows = stats.rows.filter((r) => r.views > 0);
  const moves: Move[] = [];

  // Move 1: a thumbnail that is not earning its impressions.
  const withImpressions = rows.filter((r) => r.impressions !== null && r.ctr !== null && (r.impressions ?? 0) > 0);
  if (withImpressions.length) {
    const medianImpressions = median(withImpressions.map((r) => r.impressions ?? 0));
    const pool = withImpressions.filter((r) => (r.impressions ?? 0) >= medianImpressions);
    const pick = [...(pool.length ? pool : withImpressions)].sort((a, b) => (a.ctr ?? 0) - (b.ctr ?? 0))[0];
    const totalImpressions = withImpressions.reduce((s, r) => s + (r.impressions ?? 0), 0);
    const totalClicks = withImpressions.reduce((s, r) => s + ((r.impressions ?? 0) * (r.ctr ?? 0)) / 100, 0);
    moves.push({
      kind: "thumbnail",
      href: `/outliers/${pick.id}`,
      videoId: pick.id,
      videoTitle: pick.title,
      ctr: round1(pick.ctr ?? 0),
      channelCtr: totalImpressions ? round1((totalClicks / totalImpressions) * 100) : undefined,
      impressions: pick.impressions ?? 0,
    });
  }

  // Move 2: a video people finish, that too few people are seeing.
  const withRetention = rows.filter((r) => r.avgViewPct > 0);
  if (withRetention.length > 1) {
    const medianViews = median(withRetention.map((r) => r.views));
    const pool = withRetention.filter((r) => r.views <= medianViews);
    const pick = [...(pool.length ? pool : withRetention)].sort((a, b) => b.avgViewPct - a.avgViewPct)[0];
    moves.push({
      kind: "push",
      href: `/outliers/${pick.id}`,
      videoId: pick.id,
      videoTitle: pick.title,
      avgViewPct: round1(pick.avgViewPct),
      views: pick.views,
      medianViews: Math.round(medianViews),
    });
  }

  // Move 3: the search term that is climbing.
  const term = await risingTerm(token, warnings);
  if (term) {
    moves.push({
      kind: "keyword",
      href: "/keywords",
      term: term.term,
      termViews: term.views,
      termGrowth: term.growth,
    });
  }

  return {
    mock: stats.mock,
    period: stats.period,
    moves: moves.slice(0, 3),
    publish: publishFromRows(stats.rows),
    warnings,
  };
}

// ---------- 2) first 30 seconds ----------

export interface First30Row {
  videoId: string;
  title: string;
  publishedAt: string | null;
  views: number;
  durationSec: number;
  /** Share of viewers still watching at 30 seconds, as a percentage. Lower is worse. */
  score: number;
  /** The biggest single fall-off inside the first 30 seconds. */
  dropSec: number;
  dropPoints: number;
  avgPct: number;
}

export interface First30Data {
  mock: boolean;
  period: { days: number; start: string; end: string };
  rows: First30Row[];
  warnings: string[];
}

export async function loadFirst30(token: string, days: number, limit = 12): Promise<First30Data> {
  const warnings: string[] = [];
  const stats = await loadVideoStats(token, days);
  warnings.push(...stats.warnings);
  const candidates = stats.rows.filter((r) => r.views > 0 && r.durationSec > 30).slice(0, limit);
  const rows: First30Row[] = [];

  for (const r of candidates) {
    const retention = await getRetention(token, r.id, r.durationSec, r.avgViewPct, days);
    if (!retention) {
      warnings.push(`${r.id}: no retention curve yet`);
      continue;
    }
    const cut = 30 / r.durationSec;
    const segment = retention.points.filter((p) => p.ratio <= cut);
    if (segment.length < 2) continue;
    const at30 = segment[segment.length - 1].audience;
    const worst = [...retention.drops].filter((d) => d.atSec <= 30).sort((a, b) => b.points - a.points)[0];
    rows.push({
      videoId: r.id,
      title: r.title,
      publishedAt: r.publishedAt,
      views: r.views,
      durationSec: r.durationSec,
      score: round1(Math.min(100, at30 * 100)),
      dropSec: worst?.atSec ?? 0,
      dropPoints: worst ? round1(worst.points) : 0,
      avgPct: round1(r.avgViewPct),
    });
  }

  rows.sort((a, b) => a.score - b.score);
  return { mock: stats.mock, period: stats.period, rows, warnings };
}

// ---------- 4) Shorts against long-form ----------

export interface TypeRow {
  type: string;
  views: number;
  hours: number;
  avgViewSec: number;
  avgViewPct: number;
  subsGained: number;
  subsLost: number;
}

export interface SplitData {
  mock: boolean;
  period: { days: number; start: string; end: string };
  rows: TypeRow[];
  warnings: string[];
}

export async function loadContentSplit(token: string, days: number): Promise<SplitData> {
  const warnings: string[] = [];
  const win = windowOf(days);
  let raw: Record<string, string | number>[] = [];
  try {
    raw = await query(token, {
      ...win,
      dimensions: "creatorContentType",
      metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost",
      sort: "-views",
    });
  } catch (e) {
    warnings.push(`contentType: ${e instanceof Error ? e.message : String(e)}`);
  }
  const rows: TypeRow[] = raw.map((r) => ({
    type: String(r.creatorContentType ?? "UNKNOWN"),
    views: num(r.views),
    hours: num(r.estimatedMinutesWatched) / 60,
    avgViewSec: num(r.averageViewDuration),
    avgViewPct: num(r.averageViewPercentage),
    subsGained: num(r.subscribersGained),
    subsLost: num(r.subscribersLost),
  }));
  return { mock: false, period: { days, start: win.startDate, end: win.endDate }, rows, warnings };
}

// ---------- mock ----------

function mockPublish(): PublishInsight {
  const days: SlotRow[] = [
    { key: 2, videos: 3, avgViewsPerDay: 84.2 },
    { key: 4, videos: 2, avgViewsPerDay: 61.5 },
    { key: 0, videos: 2, avgViewsPerDay: 44.1 },
    { key: 5, videos: 1, avgViewsPerDay: 22.8 },
  ];
  const hours: SlotRow[] = [
    { key: 18, videos: 3, avgViewsPerDay: 91.4 },
    { key: 21, videos: 2, avgViewsPerDay: 58.2 },
    { key: 14, videos: 2, avgViewsPerDay: 41.7 },
    { key: 10, videos: 1, avgViewsPerDay: 19.3 },
  ];
  return { videos: 8, days, hours, bestDay: days[0], bestHour: hours[0] };
}

export function mockActions(days: number): ActionsData {
  const stats = mockVideoStats(days);
  const rows = stats.rows;
  const moves: Move[] = [
    {
      kind: "thumbnail",
      href: `/outliers/${rows[2].id}`,
      videoId: rows[2].id,
      videoTitle: rows[2].title,
      ctr: 3.1,
      channelCtr: 5.4,
      impressions: 14900,
    },
    {
      kind: "push",
      href: `/outliers/${rows[4].id}`,
      videoId: rows[4].id,
      videoTitle: rows[4].title,
      avgViewPct: 51.2,
      views: 652,
      medianViews: 958,
    },
    { kind: "keyword", href: "/keywords", term: "ملخص فيلم رعب", termViews: 41, termGrowth: 17 },
  ];
  return { mock: true, period: stats.period, moves, publish: mockPublish(), warnings: [] };
}

export function mockFirst30(days: number): First30Data {
  const stats = mockVideoStats(days);
  const rows: First30Row[] = stats.rows.slice(0, 6).map((r, i) => ({
    videoId: r.id,
    title: r.title,
    publishedAt: r.publishedAt,
    views: r.views,
    durationSec: r.durationSec,
    score: Math.round((46 + i * 6.5) * 10) / 10,
    dropSec: 8 + i * 3,
    dropPoints: Math.round((18 - i * 1.6) * 10) / 10,
    avgPct: r.avgViewPct,
  }));
  rows.sort((a, b) => a.score - b.score);
  return { mock: true, period: stats.period, rows, warnings: [] };
}

export function mockContentSplit(days: number): SplitData {
  const end = addDays(new Date(), -1);
  return {
    mock: true,
    period: { days, start: dayStr(addDays(end, -(days - 1))), end: dayStr(end) },
    rows: [
      { type: "VIDEO_ON_DEMAND", views: 2405, hours: 243.6, avgViewSec: 365, avgViewPct: 39.3, subsGained: 29, subsLost: 12 },
      { type: "SHORTS", views: 1840, hours: 62.1, avgViewSec: 121, avgViewPct: 61.4, subsGained: 18, subsLost: 4 },
    ],
    warnings: [],
  };
}

// ---------- entry points ----------

export type ActionsState =
  | { kind: "mock"; data: ActionsData }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: ActionsData; email: string }
  | { kind: "error"; code: string; message: string; email: string };

export async function getActionsState(days: number): Promise<ActionsState> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockActions(days) };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    return { kind: "ready", data: await cached(`actions:${days}`, TTL, () => loadActions(token, days)), email: session.email };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { kind: "error", code: message === "invalid_grant" ? "invalid_grant" : "api", message, email: session.email };
  }
}

export type First30State =
  | { kind: "mock"; data: First30Data }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: First30Data; email: string }
  | { kind: "error"; code: string; message: string; email: string };

export type SplitState =
  | { kind: "mock"; data: SplitData }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: SplitData; email: string }
  | { kind: "error"; code: string; message: string; email: string };

type Loader<T> = (token: string, days: number) => Promise<T>;

/** Shared auth/refresh wrapper: mock → setup → signin → ready, same ladder as the videos route. */
async function stateFor<T>(
  days: number,
  key: string,
  loader: Loader<T>,
  mockData: () => T,
): Promise<{ kind: "mock"; data: T } | { kind: "setup"; hasClient: boolean; hasOwner: boolean } | { kind: "signin" } | { kind: "ready"; data: T; email: string } | { kind: "error"; code: string; message: string; email: string }> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockData() };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    return { kind: "ready", data: await cached(`${key}:${days}`, TTL, () => loader(token, days)), email: session.email };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { kind: "error", code: message === "invalid_grant" ? "invalid_grant" : "api", message, email: session.email };
  }
}

export const getFirst30State = (days: number) => stateFor(days, "first30", loadFirst30, () => mockFirst30(days));
export const getSplitState = (days: number) => stateFor(days, "split", loadContentSplit, () => mockContentSplit(days));
