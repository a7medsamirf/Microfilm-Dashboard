/**
 * YouTube Analytics API v2 (+ Reporting API status) for the channel owner.
 * Server-side only. Everything is read-only.
 */
import { gunzipSync } from "node:zlib";
import { getSession, googleConfig, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { parseDuration } from "@/lib/youtube";
import { demoWithoutSession } from "@/lib/access";
import { tokenKey } from "@/lib/cache-key";
import { addDays as addDaysPT, analyticsEnd } from "@/lib/pt";

export interface DayRow {
  date: string;
  views: number;
  hours: number;
  gained: number;
  lost: number;
}
export interface Totals {
  views: number;
  hours: number;
  gained: number;
  lost: number;
  avgViewSec: number;
}
export interface VideoRow {
  id: string;
  title: string;
  views: number;
  hours: number;
  avgSec: number;
  avgPct: number;
  subs: number;
}
/** One of the 100 retention points the Analytics API returns per video. */
export interface RetentionPoint {
  /** 0.01 … 1.00 — the exclusive end of the slice of the video. */
  ratio: number;
  /** audienceWatchRatio: share of viewers still watching at this point (can exceed 1 on rewatches). */
  audience: number;
  /** relativeRetentionPerformance: 0-1 vs all YouTube videos of similar length (0.5 = median). Null when YouTube has no comparison. */
  relative: number | null;
}
export interface RetentionDrop {
  ratio: number;
  /** Where the drop happens, in seconds (0 when the video length is unknown). */
  atSec: number;
  /** Percentage points lost between two neighbouring points. */
  points: number;
}
export interface RetentionData {
  videoId: string;
  points: RetentionPoint[];
  /** The three biggest fall-offs, largest first. */
  drops: RetentionDrop[];
  /** averageViewPercentage of the video in the same window. */
  avgPct: number | null;
  durationSec: number;
}
/** One row of insightTrafficSourceDetail (a search term, or a related video id). */
export interface SourceDetailRow {
  label: string;
  /** For RELATED_VIDEO rows this is the video title once we resolved it. */
  title?: string;
  /** The channel that owns the related video, once we resolved it. */
  channelTitle?: string;
  /** Thumbnail URL from the API; the row falls back to YouTube's own URL for the id. */
  thumbnail?: string;
  views: number;
  hours: number;
}
export interface VideoInsight {
  video: { id: string; title: string; durationSec: number; publishedAt: string | null; views: number | null } | null;
  retention: RetentionData | null;
  /** YouTube search terms that brought views to this video. */
  search: SourceDetailRow[];
  /** Videos YouTube recommended next to this one. */
  related: SourceDetailRow[];
  warnings: string[];
}
/** Impressions/CTR from the Reporting API reach report (channel_reach_basic_a1). */
export interface ReachDay {
  date: string;
  impressions: number;
  clicks: number;
  ctr: number;
}
export interface ReachVideo {
  id: string;
  title: string;
  impressions: number;
  clicks: number;
  ctr: number;
}
/**
 * One video's reach on one day.
 *
 * The per-video totals below answer "how did this video do over the whole window". The
 * same-age panel needs the daily rows instead: a video's CTR on its first day cannot be
 * recovered from a total, and comparing two uploads at the same age is the whole point of
 * that table. The rows are already parsed per day per video for the daily totals, so this
 * only keeps what was being thrown away.
 */
export interface ReachVideoDay {
  videoId: string;
  /** YYYY-MM-DD, as the report writes it (Pacific Time, like every Analytics day). */
  date: string;
  impressions: number;
  clicks: number;
  ctr: number;
}
export interface ReachData {
  state: "none" | "creating" | "waiting" | "ok" | "error";
  jobId?: string;
  /** How many daily report files were read for this answer. */
  reports: number;
  latestEnd?: string;
  window?: { from: string; to: string };
  days: ReachDay[];
  videos: ReachVideo[];
  /** Per video, per day. Empty when the report could not be read. */
  videoDays: ReachVideoDay[];
  totals: { impressions: number; clicks: number; ctr: number };
  /** True when the answer came from the in-process cache. */
  cached: boolean;
  error?: string;
}

export interface ReportingInfo {
  state: "ok" | "none" | "error";
  jobs: { id: string; reportTypeId: string; name?: string; createTime?: string }[];
  reportsAvailable: number;
  latestReportEnd?: string;
  error?: string;
}
export interface StudioData {
  mock: boolean;
  fetchedAt: string;
  channel: { title: string; subscribers: number | null };
  range: { end: string; start28: string; start365: string };
  daily: DayRow[];
  totals28: Totals;
  totals365: Totals;
  countries: { code: string; views: number; hours: number }[];
  age: { group: string; female: number; male: number; other: number }[];
  traffic: { type: string; views: number; hours: number }[];
  videos: VideoRow[];
  /** Retention + traffic detail for the top video, rendered with the page. */
  insight: VideoInsight | null;
  /** Channel-wide YouTube search terms and related-video sources (last 28 days). */
  channelSearch: SourceDetailRow[];
  channelRelated: SourceDetailRow[];
  /** Impressions and CTR from the reach report; null when the report could not be read. */
  reach: ReachData | null;
  /** 4,000-hour card. hoursLong is null when the API could not split Shorts out. */
  grant: { hoursAll: number; hoursLong: number | null; hoursShorts: number | null; split: boolean };
  reporting: ReportingInfo | null;
  warnings: string[];
}
export type StudioState =
  | { kind: "mock"; data: StudioData }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: StudioData; email: string }
  | { kind: "error"; code: string; message: string; email: string };

// Live windows are built from Pacific-Time days (lib/pt); the local pair below stays for
// the mock generators, which only need plausible timestamps relative to today.
const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function gget<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!res.ok) throw new ApiError(res.status, json.error?.message || `HTTP ${res.status}`);
  return json as T;
}

interface Report {
  columnHeaders: { name: string }[];
  rows?: (string | number)[][];
}

async function query(token: string, params: Record<string, string>): Promise<Record<string, string | number>[]> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  const r = await gget<Report>(`https://youtubeanalytics.googleapis.com/v2/reports?${qs}`, token);
  const names = r.columnHeaders.map((c) => c.name);
  return (r.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i], v])));
}

function totalsOf(rows: DayRow[], avgSec: number): Totals {
  return {
    views: rows.reduce((s, r) => s + r.views, 0),
    hours: rows.reduce((s, r) => s + r.hours, 0),
    gained: rows.reduce((s, r) => s + r.gained, 0),
    lost: rows.reduce((s, r) => s + r.lost, 0),
    avgViewSec: avgSec,
  };
}

const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

async function loadLive(token: string): Promise<StudioData> {
  // Analytics days are Pacific-Time days and lag 48-72 hours behind, so the window ends
  // yesterday in Pacific Time rather than yesterday in UTC.
  const end = analyticsEnd();
  const range = { end, start28: addDaysPT(end, -27), start365: addDaysPT(end, -364) };
  const warnings: string[] = [];
  const w = (label: string) => (e: unknown) => {
    warnings.push(`${label}: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  };

  const win28 = { startDate: range.start28, endDate: range.end };
  const win365 = { startDate: range.start365, endDate: range.end };

  const [dailyRows, avg28, avg365, countries, ageRows, traffic, videosRaw, content, chan] = await Promise.all([
    query(token, {
      ...win365,
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      sort: "day",
    }),
    query(token, { ...win28, metrics: "averageViewDuration" }).catch(w("avg28")),
    query(token, { ...win365, metrics: "averageViewDuration" }).catch(w("avg365")),
    query(token, {
      ...win28,
      dimensions: "country",
      metrics: "views,estimatedMinutesWatched",
      sort: "-views",
      maxResults: "10",
    }).catch(w("countries")),
    query(token, { ...win28, dimensions: "ageGroup,gender", metrics: "viewerPercentage" }).catch(w("age")),
    query(token, {
      ...win28,
      dimensions: "insightTrafficSourceType",
      metrics: "views,estimatedMinutesWatched",
      sort: "-views",
    }).catch(w("traffic")),
    query(token, {
      ...win28,
      dimensions: "video",
      metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained",
      sort: "-views",
      maxResults: "10",
    }).catch(w("videos")),
    query(token, { ...win365, dimensions: "creatorContentType", metrics: "views,estimatedMinutesWatched" }).catch(
      w("creatorContentType"),
    ),
    gget<{ items?: { snippet: { title: string }; statistics: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] }>(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
      token,
    ).catch(w("channel")),
  ]);

  const daily: DayRow[] = dailyRows.map((r) => ({
    date: String(r.day),
    views: n(r.views),
    hours: n(r.estimatedMinutesWatched) / 60,
    gained: n(r.subscribersGained),
    lost: n(r.subscribersLost),
  }));

  // Titles for the top videos (Data API, same OAuth token).
  const titles: Record<string, string> = {};
  if (videosRaw?.length) {
    const ids = videosRaw.map((v) => String(v.video)).join(",");
    const t = await gget<{ items?: { id: string; snippet: { title: string } }[] }>(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${ids}`,
      token,
    ).catch(w("titles"));
    t?.items?.forEach((i) => (titles[i.id] = i.snippet.title));
  }

  // Age/gender -> one row per age group.
  const ageMap = new Map<string, { female: number; male: number; other: number }>();
  for (const r of ageRows ?? []) {
    const g = String(r.ageGroup);
    const cur = ageMap.get(g) ?? { female: 0, male: 0, other: 0 };
    const v = n(r.viewerPercentage);
    if (r.gender === "female") cur.female += v;
    else if (r.gender === "male") cur.male += v;
    else cur.other += v;
    ageMap.set(g, cur);
  }

  const hoursAll = daily.reduce((s, r) => s + r.hours, 0);
  let hoursShorts: number | null = null;
  let split = false;
  if (content && content.length) {
    split = true;
    hoursShorts = content
      .filter((r) => String(r.creatorContentType) === "SHORTS")
      .reduce((s, r) => s + n(r.estimatedMinutesWatched) / 60, 0);
  }

  // Retention + traffic detail for the most-viewed video, the channel-wide search terms,
  // and the reach report. Each one degrades to null/empty with a warning.
  const topVideoId = videosRaw?.[0] ? String(videosRaw[0].video) : "";
  const [insight, channelDetails, reach] = await Promise.all([
    topVideoId
      ? getVideoInsight(token, topVideoId).catch((e: unknown) => {
          warnings.push(`insight: ${e instanceof Error ? e.message : String(e)}`);
          return null;
        })
      : Promise.resolve(null),
    sourceDetails(token, win28).catch((e: unknown) => {
      warnings.push(`trafficDetail: ${e instanceof Error ? e.message : String(e)}`);
      return { search: [], related: [] };
    }),
    loadReach(token),
  ]);
  if (insight) warnings.push(...insight.warnings);

  const ch = chan?.items?.[0];
  return {
    mock: false,
    fetchedAt: new Date().toISOString(),
    channel: {
      title: ch?.snippet.title ?? "",
      subscribers: ch && !ch.statistics.hiddenSubscriberCount ? n(ch.statistics.subscriberCount) : null,
    },
    range,
    daily,
    totals28: totalsOf(daily.slice(-28), n(avg28?.[0]?.averageViewDuration)),
    totals365: totalsOf(daily, n(avg365?.[0]?.averageViewDuration)),
    countries: (countries ?? []).map((r) => ({ code: String(r.country), views: n(r.views), hours: n(r.estimatedMinutesWatched) / 60 })),
    age: [...ageMap.entries()].sort().map(([group, v]) => ({ group, ...v })),
    traffic: (traffic ?? []).map((r) => ({
      type: String(r.insightTrafficSourceType),
      views: n(r.views),
      hours: n(r.estimatedMinutesWatched) / 60,
    })),
    videos: (videosRaw ?? []).map((r) => ({
      id: String(r.video),
      title: titles[String(r.video)] || String(r.video),
      views: n(r.views),
      hours: n(r.estimatedMinutesWatched) / 60,
      avgSec: n(r.averageViewDuration),
      avgPct: n(r.averageViewPercentage),
      subs: n(r.subscribersGained),
    })),
    insight,
    channelSearch: channelDetails.search,
    channelRelated: channelDetails.related,
    reach,
    grant: {
      hoursAll,
      hoursShorts,
      hoursLong: split ? Math.max(0, hoursAll - (hoursShorts ?? 0)) : null,
      split,
    },
    reporting: await loadReporting(token),
    warnings,
  };
}

// ---------- Reporting API (bulk reports): status only ----------

const REPORTING = "https://youtubereporting.googleapis.com/v1";
export const REPORT_TYPE = "channel_basic_a3";

async function loadReporting(token: string): Promise<ReportingInfo> {
  try {
    const jobs = await gget<{ jobs?: { id: string; reportTypeId: string; name?: string; createTime?: string }[] }>(
      `${REPORTING}/jobs`,
      token,
    );
    const list = jobs.jobs ?? [];
    if (!list.length) return { state: "none", jobs: [], reportsAvailable: 0 };
    const job = list.find((j) => j.reportTypeId === REPORT_TYPE) ?? list[0];
    const reps = await gget<{ reports?: { endTime?: string }[] }>(`${REPORTING}/jobs/${job.id}/reports?pageSize=30`, token);
    const ends = (reps.reports ?? []).map((r) => r.endTime ?? "").sort();
    return { state: "ok", jobs: list, reportsAvailable: ends.length, latestReportEnd: ends[ends.length - 1]?.slice(0, 10) };
  } catch (e) {
    return { state: "error", jobs: [], reportsAvailable: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function createReportingJob(
  token: string,
  reportTypeId: string = REPORT_TYPE,
  name = "microfilm-dashboard channel basic",
): Promise<void> {
  const res = await fetch(`${REPORTING}/jobs`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ reportTypeId, name }),
    cache: "no-store",
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(j.error?.message || `HTTP ${res.status}`);
  }
}

// ---------- retention, traffic detail and reach (per video) ----------

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{4,20}$/;
/** How far back the retention/traffic panels look. */
export const INSIGHT_DAYS = 28;

function windowOf(days: number) {
  const end = analyticsEnd();
  return { startDate: addDaysPT(end, -(days - 1)), endDate: end };
}

/** Duration + publish date + title of one video (1 quota unit, same OAuth token). */
async function videoMeta(
  token: string,
  id: string,
): Promise<{ title: string; durationSec: number; publishedAt: string | null } | null> {
  const d = await gget<{
    items?: { id: string; snippet?: { title?: string; publishedAt?: string }; contentDetails?: { duration?: string } }[];
  }>(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(id)}`, token);
  const item = d.items?.[0];
  if (!item) return null;
  return {
    title: item.snippet?.title ?? id,
    durationSec: parseDuration(item.contentDetails?.duration ?? ""),
    publishedAt: item.snippet?.publishedAt ?? null,
  };
}

/** Replace related-video ids with their titles when we can (one batched videos.list). */
async function withTitles(token: string, rows: SourceDetailRow[]): Promise<SourceDetailRow[]> {
  const ids = rows.map((r) => r.label).filter((id) => VIDEO_ID_RE.test(id));
  if (!ids.length) return rows;
  const found = new Map<string, { title: string; channelTitle?: string; thumbnail?: string }>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const d = await gget<{
      items?: {
        id: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
      }[];
    }>(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${chunk.join(",")}`, token).catch(() => null);
    d?.items?.forEach((it) =>
      found.set(it.id, {
        title: it.snippet?.title ?? it.id,
        channelTitle: it.snippet?.channelTitle,
        thumbnail: it.snippet?.thumbnails?.medium?.url ?? it.snippet?.thumbnails?.default?.url,
      }),
    );
  }
  return rows.map((r) => (found.has(r.label) ? { ...r, ...found.get(r.label) } : r));
}

function toRows(raw: Record<string, string | number>[]): SourceDetailRow[] {
  return raw.map((r) => ({
    label: String(r.insightTrafficSourceDetail ?? ""),
    views: n(r.views),
    hours: n(r.estimatedMinutesWatched) / 60,
  }));
}

/** insightTrafficSourceDetail needs one traffic type per request; 25 rows is Google's cap. */
async function sourceDetails(
  token: string,
  win: { startDate: string; endDate: string },
  videoId?: string,
): Promise<{ search: SourceDetailRow[]; related: SourceDetailRow[] }> {
  const base = {
    ...win,
    dimensions: "insightTrafficSourceDetail",
    metrics: "views,estimatedMinutesWatched",
    sort: "-views",
    maxResults: "25",
  };
  const filter = (type: string) =>
    videoId ? `insightTrafficSourceType==${type};video==${videoId}` : `insightTrafficSourceType==${type}`;
  const [search, related] = await Promise.all([
    query(token, { ...base, filters: filter("YT_SEARCH") }).catch(() => []),
    query(token, { ...base, filters: filter("RELATED_VIDEO") }).catch(() => []),
  ]);
  return {
    search: toRows(search).filter((r) => r.label && r.label !== "(not set)"),
    related: await withTitles(token, toRows(related).filter((r) => r.label)),
  };
}

/** The three biggest fall-offs between neighbouring retention points. */
function computeDrops(points: RetentionPoint[], durationSec: number): RetentionDrop[] {
  const deltas: RetentionDrop[] = [];
  for (let i = 1; i < points.length; i++) {
    const lost = (points[i - 1].audience - points[i].audience) * 100;
    if (lost <= 0) continue;
    deltas.push({ ratio: points[i].ratio, atSec: Math.round(points[i].ratio * durationSec), points: Math.round(lost * 10) / 10 });
  }
  return deltas.sort((a, b) => b.points - a.points).slice(0, 3);
}

/** The 100-point retention curve of one video, plus its three biggest drops. */
async function retentionFor(
  token: string,
  videoId: string,
  win: { startDate: string; endDate: string },
  durationSec: number,
  avgPct: number | null,
): Promise<RetentionData | null> {
  const rows = await query(token, {
    ...win,
    dimensions: "elapsedVideoTimeRatio",
    metrics: "audienceWatchRatio,relativeRetentionPerformance",
    filters: `video==${videoId}`,
    sort: "elapsedVideoTimeRatio",
    maxResults: "100",
  });
  if (!rows.length) return null;
  const points: RetentionPoint[] = rows
    .map((r) => ({
      ratio: n(r.elapsedVideoTimeRatio),
      audience: n(r.audienceWatchRatio),
      relative: r.relativeRetentionPerformance === undefined ? null : n(r.relativeRetentionPerformance),
    }))
    .filter((p) => p.ratio > 0)
    .sort((a, b) => a.ratio - b.ratio);
  if (points.length < 2) return null;

  return { videoId, points, drops: computeDrops(points, durationSec), avgPct, durationSec };
}

/** Retention only, for callers that already hold the duration and the average percentage. */
export async function getRetention(
  token: string,
  videoId: string,
  durationSec: number,
  avgPct: number | null,
  days = INSIGHT_DAYS,
): Promise<RetentionData | null> {
  const win = windowOf(days);
  return retentionFor(token, videoId, win, durationSec, avgPct).catch(() => null);
}

/** Everything the video picker shows: meta, retention, search terms, related videos. */
export async function getVideoInsight(token: string, videoId: string, days = INSIGHT_DAYS): Promise<VideoInsight> {
  const win = windowOf(days);
  const warnings: string[] = [];
  const meta = await videoMeta(token, videoId).catch((e: unknown) => {
    warnings.push(`video: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  const avg = await query(token, { ...win, metrics: "averageViewPercentage", filters: `video==${videoId}` })
    .then((rows) => (rows.length ? n(rows[0].averageViewPercentage) : null))
    .catch(() => null);
  const [retention, details] = await Promise.all([
    retentionFor(token, videoId, win, meta?.durationSec ?? 0, avg).catch((e: unknown) => {
      warnings.push(`retention: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }),
    sourceDetails(token, win, videoId).catch((e: unknown) => {
      warnings.push(`sources: ${e instanceof Error ? e.message : String(e)}`);
      return { search: [], related: [] };
    }),
  ]);
  return {
    video: meta
      ? { id: videoId, title: meta.title, durationSec: meta.durationSec, publishedAt: meta.publishedAt, views: null }
      : { id: videoId, title: videoId, durationSec: 0, publishedAt: null, views: null },
    retention,
    search: details.search,
    related: details.related,
    warnings,
  };
}

// ---------- Reporting API: impressions and CTR (reach report) ----------

/** Thumbnail impressions + CTR, from its own daily report type (a separate job). */
export const REACH_REPORT_TYPE = "channel_reach_basic_a1";
/**
 * Daily files read per answer.
 *
 * Was 14. The same-age table needs a video's CTR on its first three days, and with one or
 * two uploads a week the fourth-newest upload is often three weeks old: at 14 files its
 * day-1 reach row had already fallen out of the window, so the comparison lost CTR for
 * exactly the older uploads it exists to compare. 30 files cover a month of uploads, and
 * each file is a few KB of one row per video per day.
 */
export const REACH_MAX_REPORTS = 30;
const REACH_TTL_MS = 30 * 60_000;

/**
 * One cached reach answer per channel.
 *
 * This used to be a single module-level value, so the second channel in the header
 * switcher was served the first channel's impressions and CTR for up to half an hour.
 * Keyed by the access token, which belongs to exactly one channel.
 */
const reachCache = new Map<string, { at: number; data: ReachData }>();
/** The reach report needs its own job; remember when we last tried to create it. */
let reachJobAttemptAt = 0;
const REACH_JOB_RETRY_MS = 6 * 60 * 60_000;

/** Test hook: forget the in-process reach cache. */
export function clearReachCache(): void {
  reachCache.clear();
}

function parseCsv(raw: string): string[][] {
  // Report files can start with a UTF-8 BOM; without this the first header cell never matches.
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1);
}

async function downloadReport(token: string, url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  const bytes = buf.length > 1 && buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf;
  return bytes.toString("utf8");
}

async function fetchReach(token: string): Promise<ReachData> {
  const empty: ReachData = {
    state: "none",
    reports: 0,
    days: [],
    videos: [],
    videoDays: [],
    totals: { impressions: 0, clicks: 0, ctr: 0 },
    cached: false,
  };
  try {
    const jobs = await gget<{ jobs?: { id: string; reportTypeId: string }[] }>(`${REPORTING}/jobs`, token);
    let job = (jobs.jobs ?? []).find((j) => j.reportTypeId === REACH_REPORT_TYPE);
    if (!job) {
      // Without this job YouTube never produces an impression file, so every cell stays empty.
      // Create it once (reports land 24-48h later) and say so instead of showing dashes.
      if (Date.now() - reachJobAttemptAt > REACH_JOB_RETRY_MS) {
        reachJobAttemptAt = Date.now();
        await createReportingJob(token, REACH_REPORT_TYPE, "microfilm-dashboard reach").catch(() => null);
      }
      const after = await gget<{ jobs?: { id: string; reportTypeId: string }[] }>(`${REPORTING}/jobs`, token).catch(
        () => null,
      );
      job = (after?.jobs ?? []).find((j) => j.reportTypeId === REACH_REPORT_TYPE);
      if (!job) return { ...empty, state: "creating" };
    }

    const reps = await gget<{ reports?: { id: string; downloadUrl: string; startTime?: string; endTime?: string }[] }>(
      `${REPORTING}/jobs/${job.id}/reports?pageSize=60`,
      token,
    );
    const list = (reps.reports ?? []).slice().sort((a, b) => String(a.endTime ?? "").localeCompare(String(b.endTime ?? "")));
    if (!list.length) return { ...empty, state: "waiting", jobId: job.id };

    const use = list.slice(-REACH_MAX_REPORTS);
    const csvs = await Promise.all(use.map((r) => downloadReport(token, r.downloadUrl).catch(() => null)));

    const byDay = new Map<string, { impressions: number; clicks: number }>();
    const byVideo = new Map<string, { impressions: number; clicks: number }>();
    // The same rows, kept per video per day: the same-age table reads a video's CTR on its
    // own first days, which a window total cannot give back.
    const byVideoDay = new Map<string, { impressions: number; clicks: number }>();
    for (const csv of csvs) {
      if (!csv) continue;
      const rows = parseCsv(csv);
      if (rows.length < 2) continue;
      const head = rows[0].map((h) => h.trim());
      const iDate = head.indexOf("date");
      const iVideo = head.indexOf("video_id");
      const iImp = head.indexOf("video_thumbnail_impressions");
      const iCtr = head.indexOf("video_thumbnail_impressions_ctr");
      if (iDate < 0 || iImp < 0 || iCtr < 0) continue;
      for (const row of rows.slice(1)) {
        const impressions = Number(row[iImp]) || 0;
        if (impressions <= 0) continue;
        // The CSV carries CTR as a percentage (4.62 = 4.62%); clicks are derived from it.
        const clicks = (impressions * (Number(row[iCtr]) || 0)) / 100;
        const day = row[iDate];
        const dv = byDay.get(day) ?? { impressions: 0, clicks: 0 };
        byDay.set(day, { impressions: dv.impressions + impressions, clicks: dv.clicks + clicks });
        const vid = iVideo >= 0 ? row[iVideo] : "";
        if (vid) {
          const vv = byVideo.get(vid) ?? { impressions: 0, clicks: 0 };
          byVideo.set(vid, { impressions: vv.impressions + impressions, clicks: vv.clicks + clicks });
          const vk = `${vid}|${day}`;
          const vd = byVideoDay.get(vk) ?? { impressions: 0, clicks: 0 };
          byVideoDay.set(vk, { impressions: vd.impressions + impressions, clicks: vd.clicks + clicks });
        }
      }
    }

    const days: ReachDay[] = [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, v]) => ({
        date,
        impressions: Math.round(v.impressions),
        clicks: Math.round(v.clicks),
        ctr: v.impressions ? (v.clicks / v.impressions) * 100 : 0,
      }));

    // Keep every video the report mentions: the per-video table needs a row for each one.
    const topVideos = [...byVideo.entries()].sort((a, b) => b[1].impressions - a[1].impressions);
    const ids = topVideos.map(([id]) => id);
    const titles = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 50) {
      const d = await gget<{ items?: { id: string; snippet?: { title?: string } }[] }>(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${ids.slice(i, i + 50).join(",")}`,
        token,
      ).catch(() => null);
      d?.items?.forEach((it) => titles.set(it.id, it.snippet?.title ?? it.id));
    }

    const impressions = days.reduce((s, d) => s + d.impressions, 0);
    const clicks = days.reduce((s, d) => s + d.clicks, 0);
    const ends = use.map((r) => String(r.endTime ?? "").slice(0, 10)).filter(Boolean).sort();
    return {
      state: days.length ? "ok" : "waiting",
      jobId: job.id,
      reports: use.length,
      latestEnd: ends[ends.length - 1],
      window: days.length ? { from: days[0].date, to: days[days.length - 1].date } : undefined,
      days,
      videoDays: [...byVideoDay.entries()].map(([k, v]) => {
        const split = k.indexOf("|");
        return {
          videoId: k.slice(0, split),
          date: k.slice(split + 1),
          impressions: Math.round(v.impressions),
          clicks: Math.round(v.clicks),
          ctr: v.impressions ? (v.clicks / v.impressions) * 100 : 0,
        };
      }),
      videos: topVideos.map(([id, v]) => ({
        id,
        title: titles.get(id) ?? id,
        impressions: Math.round(v.impressions),
        clicks: Math.round(v.clicks),
        ctr: v.impressions ? (v.clicks / v.impressions) * 100 : 0,
      })),
      totals: { impressions, clicks: Math.round(clicks), ctr: impressions ? (clicks / impressions) * 100 : 0 },
      cached: false,
    };
  } catch (e) {
    return { ...empty, state: "error", error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Impressions + CTR. There is no database in this project, so the parsed answer lives in a
 * per-instance memory cache for 30 minutes and nothing is written to disk. A cold start
 * simply downloads the newest daily files again.
 */
export async function loadReach(token: string): Promise<ReachData> {
  const key = tokenKey(token);
  const hit = reachCache.get(key);
  if (hit && Date.now() - hit.at < REACH_TTL_MS) return { ...hit.data, cached: true };
  const data = await fetchReach(token);
  reachCache.set(key, { at: Date.now(), data });
  return data;
}

// ---------- mock ----------

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function mockStudio(): StudioData {
  const r = rng(42);
  const end = addDays(new Date(), -1);
  const daily: DayRow[] = [];
  for (let i = 364; i >= 0; i--) {
    const d = addDays(end, -i);
    const growth = 1 + (364 - i) / 260;
    const wave = 1 + 0.25 * Math.sin(i / 4.3);
    const views = Math.round((70 + r() * 60) * growth * wave);
    daily.push({
      date: dayStr(d),
      views,
      hours: views * (0.035 + r() * 0.02),
      gained: Math.round(views / 90 + r() * 2),
      lost: Math.round(r() * 1.6),
    });
  }
  const t28 = totalsOf(daily.slice(-28), 168);
  const t365 = totalsOf(daily, 191);
  const hoursAll = t365.hours;
  const hoursShorts = hoursAll * 0.18;
  const titles = [
    "ازاي تعمل فيلم بموبايلك",
    "أخطاء المونتاج اللي بتقتل الفيديو",
    "أفضل 5 كاميرات للمبتدئين",
    "كواليس تصوير فيلم قصير",
    "مقارنة بين برامج المونتاج",
    "إضاءة سينمائية بأقل تكلفة",
    "ازاي تكتب سيناريو من الصفر",
    "تجربة مايك لاسلكي رخيص",
    "تحدي فيلم في 24 ساعة",
    "رد على أسئلتكم",
  ];
  return {
    mock: true,
    fetchedAt: new Date().toISOString(),
    channel: { title: "MicroFilm", subscribers: 742 },
    range: { end: dayStr(end), start28: dayStr(addDays(end, -27)), start365: dayStr(addDays(end, -364)) },
    daily,
    totals28: t28,
    totals365: t365,
    countries: [
      ["EG", 0.46],
      ["SA", 0.14],
      ["DZ", 0.07],
      ["IQ", 0.06],
      ["MA", 0.05],
      ["AE", 0.04],
      ["JO", 0.03],
      ["LY", 0.03],
      ["SD", 0.02],
      ["US", 0.02],
    ].map(([code, p]) => ({ code: code as string, views: Math.round(t28.views * (p as number)), hours: t28.hours * (p as number) })),
    age: [
      ["age13-17", 12, 3, 0],
      ["age18-24", 24, 9, 0],
      ["age25-34", 28, 8, 0],
      ["age35-44", 7, 3, 0],
      ["age45-54", 2, 1, 0],
      ["age55-64", 1, 0.5, 0],
      ["age65-", 0.5, 0.2, 0],
    ].map(([group, male, female, other]) => ({ group: group as string, male: male as number, female: female as number, other: other as number })),
    traffic: [
      ["YT_SEARCH", 0.31],
      ["SUGGESTED_VIDEO", 0.24],
      ["BROWSE", 0.22],
      ["SHORTS", 0.09],
      ["EXT_URL", 0.06],
      ["NOTIFICATION", 0.04],
      ["PLAYLIST", 0.04],
    ].map(([type, p]) => ({ type: type as string, views: Math.round(t28.views * (p as number)), hours: t28.hours * (p as number) })),
    videos: titles.map((title, i) => ({
      id: `mock${i}`,
      title,
      views: Math.round((t28.views / 6) * Math.pow(0.72, i)),
      hours: (t28.hours / 6) * Math.pow(0.72, i),
      avgSec: 300 - i * 14,
      avgPct: 52 - i * 2.4,
      subs: Math.round(40 * Math.pow(0.7, i)),
    })),
    insight: mockVideoInsight("mock0"),
    channelSearch: mockVideoInsight("mock0").search,
    channelRelated: mockVideoInsight("mock0").related,
    reach: mockReach(),
    grant: { hoursAll, hoursShorts, hoursLong: hoursAll - hoursShorts, split: true },
    reporting: { state: "none", jobs: [], reportsAvailable: 0 },
    warnings: [],
  };
}

// ---------- mock: retention, search terms, reach ----------

const MOCK_TITLES = [
  "ازاي تعمل فيلم بموبايلك",
  "أخطاء المونتاج اللي بتقتل الفيديو",
  "أفضل 5 كاميرات للمبتدئين",
  "كواليس تصوير فيلم قصير",
  "مقارنة بين برامج المونتاج",
  "إضاءة سينمائية بأقل تكلفة",
  "ازاي تكتب سيناريو من الصفر",
  "تجربة مايك لاسلكي رخيص",
  "تحدي فيلم في 24 ساعة",
  "رد على أسئلتكم",
  "أرخص إعداد تصوير في البيت",
  "ليه الفيديو بتاعك مش بيتشاف",
  "أول دقيقة في الفيديو",
  "تجربة عدسة 50mm",
  "مراجعة ترايبود رخيص",
];

const MOCK_CHANNELS = ["سينما بالعربي", "قناة الرعب", "ملخصات أفلام", "Film Recap AR", "سينما كلاسيك"];

const MOCK_THUMB =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#6366f1'/><stop offset='1' stop-color='#0ea5e9'/></linearGradient></defs><rect width='320' height='180' fill='url(#g)'/><polygon points='142,62 142,118 196,90' fill='white' opacity='0.92'/></svg>",
  );

const MOCK_SEARCH = [
  "ازاي اعمل فيلم قصير",
  "برامج مونتاج للمبتدئين",
  "افضل كاميرا للمبتدئين",
  "شرح اضاءة سينمائية",
  "ازاي اكتب سيناريو",
  "تصوير فيلم بالموبايل",
  "اخراج فيلم قصير",
  "مونتاج فيلم قصير",
];

export function mockVideoInsight(videoId = "mock0"): VideoInsight {
  const idx = Number(/(\d+)$/.exec(videoId)?.[1] ?? 0) || 0;
  const title = MOCK_TITLES[idx % MOCK_TITLES.length];
  const durationSec = 600 + (idx % 5) * 90;
  const r = rng(11 + idx);
  const points: RetentionPoint[] = [];
  for (let i = 1; i <= 100; i++) {
    const ratio = i / 100;
    const decay = 0.96 - 0.52 * Math.pow(ratio, 0.55);
    const cliff = (ratio > 0.19 ? 0.05 : 0) + (ratio > 0.63 ? 0.045 : 0);
    const audience = Math.max(0.06, decay - cliff + (r() - 0.5) * 0.012);
    const relative = Math.max(0, Math.min(1, 0.5 + 0.32 * Math.sin(ratio * 6 + idx) - 0.2 * ratio + (r() - 0.5) * 0.04));
    points.push({
      ratio: Math.round(ratio * 100) / 100,
      audience: Math.round(audience * 1000) / 1000,
      relative: Math.round(relative * 1000) / 1000,
    });
  }
  const search = MOCK_SEARCH.slice(0, 6).map((label, i) => ({
    label,
    views: Math.round(4200 * Math.pow(0.72, i)),
    hours: Math.round(180 * Math.pow(0.7, i)),
  }));
  const related = MOCK_TITLES.slice(0, 14).map((t, i) => ({
    label: `mockRel${i}`,
    title: t,
    channelTitle: MOCK_CHANNELS[i % MOCK_CHANNELS.length],
    // A neutral placeholder: the sample ids are not real videos, so no thumbnail exists.
    thumbnail: MOCK_THUMB,
    views: Math.round(2600 * Math.pow(0.7, i)),
    hours: Math.round(95 * Math.pow(0.7, i)),
  }));
  return {
    video: { id: videoId, title, durationSec, publishedAt: addDays(new Date(), -(3 + idx * 4)).toISOString(), views: null },
    retention: { videoId, points, drops: computeDrops(points, durationSec), avgPct: 41 - idx, durationSec },
    search,
    related,
    warnings: [],
  };
}

export function mockReach(): ReachData {
  const r = rng(23);
  const end = addDays(new Date(), -2);
  const days: ReachDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const impressions = Math.round(900 + r() * 500);
    const ctr = 4.2 + r() * 2.4;
    days.push({
      date: dayStr(addDays(end, -i)),
      impressions,
      clicks: Math.round((impressions * ctr) / 100),
      ctr: Math.round(ctr * 100) / 100,
    });
  }
  const videos: ReachVideo[] = MOCK_TITLES.slice(0, 5).map((title, i) => {
    const impressions = Math.round(3200 * Math.pow(0.66, i));
    const ctr = 6.4 - i * 0.5;
    return {
      id: `mock${i}`,
      title,
      impressions,
      clicks: Math.round((impressions * ctr) / 100),
      ctr: Math.round(ctr * 100) / 100,
    };
  });
  const impressions = days.reduce((s, d) => s + d.impressions, 0);
  const clicks = days.reduce((s, d) => s + d.clicks, 0);
  return {
    state: "ok",
    jobId: "mock-reach-job",
    reports: days.length,
    latestEnd: days[days.length - 1].date,
    window: { from: days[0].date, to: days[days.length - 1].date },
    days,
    videos,
    // The mock videos only carry window totals; the same-age panel falls back to its own
    // fixture when it runs in mock mode.
    videoDays: [],
    totals: { impressions, clicks, ctr: impressions ? (clicks / impressions) * 100 : 0 },
    cached: false,
  };
}

// ---------- entry point for the page ----------

export async function getStudioState(): Promise<StudioState> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockStudio() };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    return { kind: "ready", data: await loadLive(token), email: session.email };
  } catch (e) {
    if (e instanceof Error && e.message === "invalid_grant") {
      return { kind: "error", code: "invalid_grant", message: "invalid_grant", email: session.email };
    }
    const status = e instanceof ApiError ? e.status : 0;
    return {
      kind: "error",
      code: status === 403 ? "forbidden" : status === 401 ? "unauth" : "api",
      message: e instanceof Error ? e.message : String(e),
      email: session.email,
    };
  }
}
