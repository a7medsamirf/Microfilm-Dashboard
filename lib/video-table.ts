/**
 * Every video on the channel with its own numbers, from the same YouTube Analytics API v2
 * the studio page already uses. Impressions and CTR come from the reach report (the Analytics
 * API has no impression metric), so they carry their own window.
 *
 * Server-side only. Read-only.
 */
import { getSession, googleConfig, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { getVideoInsight, loadReach, mockVideoInsight, type VideoInsight } from "@/lib/studio";
import { getOwnUploads, parseDuration } from "@/lib/youtube";
import { demoWithoutSession } from "@/lib/access";
import { addDays as addDaysPT, analyticsEnd } from "@/lib/pt";

/** The periods the page offers. Anything else falls back to 28. */
export const VIDEO_STATS_PERIODS = [7, 28, 90, 365] as const;
export type VideoStatsDays = (typeof VIDEO_STATS_PERIODS)[number];

export function toVideoStatsDays(raw: string | null | undefined): VideoStatsDays {
  const value = Number(raw);
  return (VIDEO_STATS_PERIODS as readonly number[]).includes(value) ? (value as VideoStatsDays) : 28;
}

export interface VideoStatRow {
  id: string;
  title: string;
  publishedAt: string | null;
  durationSec: number;
  /** SHORTS or long-form, from Analytics' creatorContentType; falls back to the length. */
  kind: "short" | "long" | null;
  views: number;
  hours: number;
  avgViewSec: number;
  avgViewPct: number;
  likes: number;
  comments: number;
  shares: number;
  subsGained: number;
  subsLost: number;
  subsNet: number;
  /** Lifetime views from the Data API, for context next to the period number. */
  lifetimeViews: number | null;
  /** Null when the video is outside the reach report's rows. */
  impressions: number | null;
  /** Percent: 4.6 means 4.6%. Null when impressions are unknown. */
  ctr: number | null;
}

export interface VideoStatsTotals {
  videos: number;
  views: number;
  hours: number;
  likes: number;
  comments: number;
  shares: number;
  subsGained: number;
  subsLost: number;
  subsNet: number;
  /** Weighted by views across the period. */
  avgViewSec: number;
  avgViewPct: number;
  impressions: number | null;
  ctr: number | null;
}

export interface VideoStatsData {
  mock: boolean;
  fetchedAt: string;
  period: { days: number; start: string; end: string };
  rows: VideoStatRow[];
  totals: VideoStatsTotals;
  reach: {
    state: string;
    reports: number;
    latestEnd?: string;
    days: number;
    window?: { from: string; to: string };
    error?: string;
  } | null;
  /** Where the Shorts/long split came from: YouTube's own type, or the length rule for all rows. */
  kindSource: "youtube" | "duration";
  warnings: string[];
}

export type VideoStatsState =
  | { kind: "mock"; data: VideoStatsData }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: VideoStatsData; email: string }
  | { kind: "error"; code: string; message: string; email: string };

// The mock generators below work in Date arithmetic relative to today; the live windows use
// Pacific-Time days (lib/pt).
const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

const METRICS = [
  "views",
  "estimatedMinutesWatched",
  "averageViewDuration",
  "averageViewPercentage",
  "likes",
  "comments",
  "shares",
  "subscribersGained",
  "subscribersLost",
].join(",");

/** The metrics the studio page already asks for. Used as a fallback if the wider set is refused. */
const CORE_METRICS = "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost";

/** The Analytics API caps a page at 200 rows. Five pages is 1,000 videos, far past this channel. */
const PAGE = 200;
const MAX_PAGES = 5;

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

/** Title, publish date and length for a batch of ids (1 quota unit per 50). */
async function metaFor(
  token: string,
  ids: string[],
): Promise<Map<string, { title: string; publishedAt: string | null; durationSec: number; lifetimeViews: number | null }>> {
  const map = new Map<string, { title: string; publishedAt: string | null; durationSec: number; lifetimeViews: number | null }>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${chunk.join(",")}`,
      { headers: { authorization: `Bearer ${token}` }, cache: "no-store" },
    );
    if (!res.ok) continue;
    const json = (await res.json().catch(() => ({}))) as {
      items?: {
        id: string;
        snippet?: { title?: string; publishedAt?: string };
        contentDetails?: { duration?: string };
        statistics?: { viewCount?: string };
      }[];
    };
    for (const item of json.items ?? []) {
      map.set(item.id, {
        title: item.snippet?.title ?? item.id,
        publishedAt: item.snippet?.publishedAt ?? null,
        durationSec: parseDuration(item.contentDetails?.duration ?? ""),
        lifetimeViews: item.statistics?.viewCount ? Number(item.statistics.viewCount) : null,
      });
    }
  }
  return map;
}

/**
 * SHORTS / VIDEO_ON_DEMAND per video.
 *
 * `video` is not a supported dimension of the playback-details report on its own, so the batch
 * query passes the same videos as a multi-value filter: YouTube allows a filter to be added to
 * the dimensions when it is given several values. Videos the batch misses get one query each.
 */
async function loadKinds(
  token: string,
  win: { startDate: string; endDate: string },
  ids: string[],
): Promise<{ map: Map<string, "short" | "long">; error?: string }> {
  const map = new Map<string, "short" | "long">();
  let error: string | undefined;
  const take = (id: string, type: string) => {
    if (type === "SHORTS") map.set(id, "short");
    else if (type === "VIDEO_ON_DEMAND" || type === "LIVE_STREAM") map.set(id, "long");
  };

  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 40) chunks.push(ids.slice(i, i + 40));
  for (const chunk of chunks) {
    try {
      const rows = await query(token, {
        ...win,
        dimensions: "video,creatorContentType",
        filters: `video==${chunk.join(",")}`,
        metrics: "views",
        sort: "-views",
        maxResults: "200",
      });
      for (const r of rows) take(String(r.video), String(r.creatorContentType ?? ""));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  for (const id of ids.filter((x) => !map.has(x)).slice(0, 25)) {
    try {
      const rows = await query(token, {
        ...win,
        dimensions: "creatorContentType",
        filters: `video==${id}`,
        metrics: "views",
        sort: "-views",
      });
      for (const r of rows) {
        const type = String(r.creatorContentType ?? "");
        if (type === "SHORTS" || type === "VIDEO_ON_DEMAND" || type === "LIVE_STREAM") {
          take(id, type);
          break;
        }
      }
    } catch (e) {
      error = error ?? (e instanceof Error ? e.message : String(e));
    }
  }

  return { map, error };
}

/** YouTube's own length limit for a Short, used only when the type itself is missing. */
export const SHORT_MAX_SEC = 180;

const kindByDuration = (durationSec: number): "short" | "long" | null => {
  if (durationSec <= 0) return null;
  return durationSec <= SHORT_MAX_SEC ? "short" : "long";
};

export async function loadVideoStats(token: string, days: number): Promise<VideoStatsData> {
  // Analytics days are Pacific-Time days and lag 48-72 hours: the window ends yesterday in
  // Pacific Time, not yesterday in UTC.
  const end = analyticsEnd();
  const win = { startDate: addDaysPT(end, -(days - 1)), endDate: end };
  const warnings: string[] = [];

  const raw: Record<string, string | number>[] = [];
  let metrics = METRICS;
  for (let page = 0; page < MAX_PAGES; page++) {
    try {
      const rows = await query(token, {
        ...win,
        dimensions: "video",
        metrics,
        sort: "-views",
        maxResults: String(PAGE),
        startIndex: String(page * PAGE + 1),
      });
      raw.push(...rows);
      if (rows.length < PAGE) break;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // A refused metric combination must not take the whole table down: retry the same page
      // with the smaller set the studio page already uses.
      if (metrics !== CORE_METRICS) {
        metrics = CORE_METRICS;
        warnings.push(`videos: ${message} (retried with the core metrics)`);
        page -= 1;
        continue;
      }
      warnings.push(`videos: ${message}`);
      break;
    }
  }

  const meta = await metaFor(
    token,
    raw.map((r) => String(r.video)),
  ).catch((e: unknown) => {
    warnings.push(`titles: ${e instanceof Error ? e.message : String(e)}`);
    return new Map<string, { title: string; publishedAt: string | null; durationSec: number; lifetimeViews: number | null }>();
  });

  const kindsResult = await loadKinds(
    token,
    win,
    raw.map((r) => String(r.video)),
  ).catch((e: unknown) => {
    warnings.push(`content types: ${e instanceof Error ? e.message : String(e)}`);
    return { map: new Map<string, "short" | "long">(), error: undefined };
  });
  const kinds = kindsResult.map;
  if (kindsResult.error) warnings.push(`content types: ${kindsResult.error}`);

  const reach = await loadReach(token).catch((e: unknown) => {
    warnings.push(`reach: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  const reachById = new Map((reach?.videos ?? []).map((v) => [v.id, v]));

  const rows: VideoStatRow[] = raw.map((r) => {
    const id = String(r.video);
    const m = meta.get(id);
    const hit = reachById.get(id);
    const gained = num(r.subscribersGained);
    const lost = num(r.subscribersLost);
    return {
      id,
      title: m?.title ?? hit?.title ?? id,
      publishedAt: m?.publishedAt ?? null,
      durationSec: m?.durationSec ?? 0,
      kind: kinds.get(id) ?? null,
      views: num(r.views),
      hours: num(r.estimatedMinutesWatched) / 60,
      avgViewSec: num(r.averageViewDuration),
      avgViewPct: num(r.averageViewPercentage),
      likes: num(r.likes),
      comments: num(r.comments),
      shares: num(r.shares),
      subsGained: gained,
      subsLost: lost,
      subsNet: gained - lost,
      lifetimeViews: m?.lifetimeViews ?? null,
      impressions: hit ? hit.impressions : null,
      ctr: hit ? hit.ctr : null,
    };
  });

  // A video that exists but had no views in this window still belongs in "every video".
  const seen = new Set(rows.map((r) => r.id));
  try {
    const uploads = await getOwnUploads(60);
    for (const u of uploads) {
      if (seen.has(u.id)) continue;
      const hit = reachById.get(u.id);
      rows.push({
        id: u.id,
        title: u.title,
        publishedAt: u.publishedAt ?? null,
        durationSec: u.durationSec ?? 0,
        kind: kinds.get(u.id) ?? null,
        views: 0,
        hours: 0,
        avgViewSec: 0,
        avgViewPct: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        subsGained: 0,
        subsLost: 0,
        subsNet: 0,
        lifetimeViews: u.views ?? null,
        impressions: hit?.impressions ?? null,
        ctr: hit?.ctr ?? null,
      });
    }
  } catch (e) {
    warnings.push(`uploads: ${e instanceof Error ? e.message : String(e)}`);
  }

  rows.sort((a, b) => b.views - a.views || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

  // Never mix the two answers: either every video carries YouTube's own type, or the whole
  // table is classified by length and the page says so.
  const kindSource: "youtube" | "duration" =
    rows.length > 0 && rows.every((r) => r.kind !== null) ? "youtube" : "duration";
  if (kindSource === "duration") {
    for (const row of rows) row.kind = kindByDuration(row.durationSec);
    if (rows.length) warnings.push("content types: YouTube did not return a type for every video, classified by length");
  }

  const views = rows.reduce((s, r) => s + r.views, 0);
  const sum = (pick: (r: VideoStatRow) => number) => rows.reduce((s, r) => s + pick(r), 0);
  const gained = sum((r) => r.subsGained);
  const lost = sum((r) => r.subsLost);
  const totals: VideoStatsTotals = {
    videos: rows.length,
    views,
    hours: sum((r) => r.hours),
    likes: sum((r) => r.likes),
    comments: sum((r) => r.comments),
    shares: sum((r) => r.shares),
    subsGained: gained,
    subsLost: lost,
    subsNet: gained - lost,
    avgViewSec: views ? rows.reduce((s, r) => s + r.avgViewSec * r.views, 0) / views : 0,
    avgViewPct: views ? rows.reduce((s, r) => s + r.avgViewPct * r.views, 0) / views : 0,
    // Only the reach report knows channel-wide impressions, so its own totals are used here
    // rather than a partial sum over the rows that happen to appear in it.
    impressions: reach && reach.state === "ok" ? reach.totals.impressions : null,
    ctr: reach && reach.state === "ok" ? reach.totals.ctr : null,
  };

  return {
    mock: false,
    fetchedAt: new Date().toISOString(),
    period: { days, start: win.startDate, end: win.endDate },
    rows,
    totals,
    reach: reach
      ? {
          state: reach.state,
          reports: reach.reports,
          latestEnd: reach.latestEnd,
          days: reach.days.length,
          window: reach.window,
          error: reach.error,
        }
      : null,
    kindSource,
    warnings,
  };
}

// ---------- mock (YOUTUBE_MOCK=1 only) ----------

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const MOCK_VIDEOS = [
  "بعد نهاية العالم، المدن بقت بتجري على عجل وبتأكل أي مدينة تقف في طريقها | ملخص فيلم",
  "اتحبس في المصعد والناس برا بقوا زومبي… إزاي عاش ١٠٠ دقيقة ؟ | ملخص فيلم",
  "مصاصين دماء حاصروا بلد كاملة ٣٠ يوم بعد ما الشمس اختفت ! | ملخص فيلم رعب",
  "المدينة اختفت في ضباب غامض .. واللي خرج من جواه كان أرعب وحوش شافتها البشرية !",
  "المسؤولين عارفين إن العلاج موجود.. وخبّوه عشان يقتلوا الناس ! | ملخص فيلم",
  "جزيرة كاملة بقت مسرح لجريمة.. وكل اللي فيها متهم | ملخص فيلم",
  "طفل عنده سر بيقتل أي حد يقرب منه | ملخص فيلم رعب",
  "بعد ٢٠ سنة في الفضاء.. رجعوا الأرض ولقوا كل حاجة اتغيرت | ملخص فيلم",
];

export function mockVideoStats(days: number): VideoStatsData {
  const r = rng(7 + days);
  const end = addDays(new Date(), -1);
  const start = addDays(end, -(days - 1));
  const rows: VideoStatRow[] = MOCK_VIDEOS.map((title, i) => {
    const views = Math.round((2600 / Math.pow(1.45, i)) * (days / 28) * (0.85 + r() * 0.3));
    const avgViewPct = 32 + r() * 16;
    // Two of the sample videos are Shorts so both lists have rows in mock mode.
    const durationSec = i % 4 === 3 ? 42 + Math.round(r() * 15) : 600 + Math.round(r() * 420);
    const impressions = Math.round(views * (6 + r() * 8));
    return {
      id: `mock${i}`,
      title,
      publishedAt: addDays(end, -(3 + i * 6)).toISOString(),
      durationSec,
      kind: durationSec <= 60 ? "short" : "long",
      views,
      hours: (views * (durationSec * (avgViewPct / 100))) / 3600,
      avgViewSec: Math.round(durationSec * (avgViewPct / 100)),
      avgViewPct: Math.round(avgViewPct * 10) / 10,
      likes: Math.round(views * (0.02 + r() * 0.02)),
      comments: Math.round(views * (0.002 + r() * 0.003)),
      shares: Math.round(views * (0.001 + r() * 0.002)),
      subsGained: Math.round(views * (0.012 + r() * 0.01)),
      subsLost: Math.round(r() * 3),
      subsNet: 0,
      lifetimeViews: Math.round(views * (1.4 + r())),
      impressions,
      ctr: Math.round((3 + r() * 5) * 100) / 100,
    };
  });
  for (const row of rows) row.subsNet = row.subsGained - row.subsLost;
  const views = rows.reduce((s, row) => s + row.views, 0);
  const gained = rows.reduce((s, row) => s + row.subsGained, 0);
  const lost = rows.reduce((s, row) => s + row.subsLost, 0);
  const impressions = rows.reduce((s, row) => s + (row.impressions ?? 0), 0);
  const clicks = rows.reduce((s, row) => s + ((row.impressions ?? 0) * (row.ctr ?? 0)) / 100, 0);
  return {
    mock: true,
    fetchedAt: new Date().toISOString(),
    period: { days, start: dayStr(start), end: dayStr(end) },
    rows,
    totals: {
      videos: rows.length,
      views,
      hours: rows.reduce((s, row) => s + row.hours, 0),
      likes: rows.reduce((s, row) => s + row.likes, 0),
      comments: rows.reduce((s, row) => s + row.comments, 0),
      shares: rows.reduce((s, row) => s + row.shares, 0),
      subsGained: gained,
      subsLost: lost,
      subsNet: gained - lost,
      avgViewSec: views ? rows.reduce((s, row) => s + row.avgViewSec * row.views, 0) / views : 0,
      avgViewPct: views ? rows.reduce((s, row) => s + row.avgViewPct * row.views, 0) / views : 0,
      impressions,
      ctr: impressions ? (clicks / impressions) * 100 : null,
    },
    reach: {
      state: "ok",
      reports: 7,
      latestEnd: dayStr(addDays(end, -1)),
      days: 7,
      window: { from: dayStr(addDays(end, -6)), to: dayStr(end) },
    },
    kindSource: "youtube",
    warnings: [],
  };
}

// ---------- one video ----------


// ---------- one video ----------

export interface VideoDayRow {
  date: string;
  views: number;
  hours: number;
  gained: number;
  lost: number;
}

export interface OneVideoStats {
  row: VideoStatRow;
  daily: VideoDayRow[];
  period: { days: number; start: string; end: string };
  reach: { state: string; days: number; window?: { from: string; to: string } } | null;
  /** Retention curve, search terms and related videos (same call the studio page uses). */
  insight: import("@/lib/studio").VideoInsight | null;
  warnings: string[];
}

const emptyRow = (id: string): VideoStatRow => ({
  id,
  title: id,
  publishedAt: null,
  durationSec: 0,
  kind: null,
  views: 0,
  hours: 0,
  avgViewSec: 0,
  avgViewPct: 0,
  likes: 0,
  comments: 0,
  shares: 0,
  subsGained: 0,
  subsLost: 0,
  subsNet: 0,
  lifetimeViews: null,
  impressions: null,
  ctr: null,
});

export async function loadOneVideo(token: string, days: number, videoId: string): Promise<OneVideoStats> {
  const { getVideoInsight } = await import("@/lib/studio");
  const end = analyticsEnd();
  const win = { startDate: addDaysPT(end, -(days - 1)), endDate: end };
  const warnings: string[] = [];
  const filter = `video==${videoId}`;

  const [rowsRaw, dailyRaw] = await Promise.all([
    query(token, { ...win, dimensions: "video", metrics: METRICS, filters: filter }).catch((e: unknown) => {
      warnings.push(`video: ${e instanceof Error ? e.message : String(e)}`);
      return [] as Record<string, string | number>[];
    }),
    query(token, {
      ...win,
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      filters: filter,
      sort: "day",
    }).catch((e: unknown) => {
      warnings.push(`daily: ${e instanceof Error ? e.message : String(e)}`);
      return [] as Record<string, string | number>[];
    }),
  ]);

  const meta = await metaFor(token, [videoId]).catch(() => new Map());
  const m = meta.get(videoId);
  const reach = await loadReach(token).catch(() => null);
  const hit = reach?.videos.find((v) => v.id === videoId);

  const raw = rowsRaw[0];
  const row: VideoStatRow = raw
    ? {
        id: videoId,
        title: m?.title ?? hit?.title ?? videoId,
        publishedAt: m?.publishedAt ?? null,
        durationSec: m?.durationSec ?? 0,
        kind: kindByDuration(m?.durationSec ?? 0),
        views: num(raw.views),
        hours: num(raw.estimatedMinutesWatched) / 60,
        avgViewSec: num(raw.averageViewDuration),
        avgViewPct: num(raw.averageViewPercentage),
        likes: num(raw.likes),
        comments: num(raw.comments),
        shares: num(raw.shares),
        subsGained: num(raw.subscribersGained),
        subsLost: num(raw.subscribersLost),
        subsNet: num(raw.subscribersGained) - num(raw.subscribersLost),
        lifetimeViews: m?.lifetimeViews ?? null,
        impressions: hit ? hit.impressions : null,
        ctr: hit ? hit.ctr : null,
      }
    : { ...emptyRow(videoId), title: m?.title ?? hit?.title ?? videoId, publishedAt: m?.publishedAt ?? null, durationSec: m?.durationSec ?? 0, impressions: hit?.impressions ?? null, ctr: hit?.ctr ?? null };

  const daily: VideoDayRow[] = dailyRaw.map((r) => ({
    date: String(r.day),
    views: num(r.views),
    hours: num(r.estimatedMinutesWatched) / 60,
    gained: num(r.subscribersGained),
    lost: num(r.subscribersLost),
  }));

  const insight = await getVideoInsight(token, videoId, days).catch((e: unknown) => {
    warnings.push(`insight: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  if (insight) warnings.push(...insight.warnings);

  return {
    row,
    daily,
    period: { days, start: win.startDate, end: win.endDate },
    reach: reach ? { state: reach.state, days: reach.days.length, window: reach.window } : null,
    insight,
    warnings,
  };
}

export function mockOneVideo(days: number, videoId: string): OneVideoStats {
  const all = mockVideoStats(days);
  const row = all.rows.find((r) => r.id === videoId) ?? all.rows[0];
  const r = rng(3 + days);
  const end = addDays(new Date(), -1);
  const daily: VideoDayRow[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const views = Math.round((row.views / days) * (0.6 + r() * 0.9));
    daily.push({
      date: dayStr(addDays(end, -i)),
      views,
      hours: (views * row.avgViewSec) / 3600,
      gained: Math.round(views * 0.012),
      lost: Math.round(r()),
    });
  }
  return {
    row,
    daily,
    period: all.period,
    reach: all.reach,
    insight: mockVideoInsight(row.id),
    warnings: [],
  };
}

export type OneVideoState =
  | { kind: "mock"; data: OneVideoStats }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: OneVideoStats; email: string }
  | { kind: "error"; code: string; message: string; email: string };

export async function getOneVideoState(days: number, videoId: string): Promise<OneVideoState> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockOneVideo(days, videoId) };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    return { kind: "ready", data: await loadOneVideo(token, days, videoId), email: session.email };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      kind: "error",
      code: message === "invalid_grant" ? "invalid_grant" : "api",
      message,
      email: session.email,
    };
  }
}

// ---------- entry point for the list ----------

export async function getVideoStatsState(days: number): Promise<VideoStatsState> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockVideoStats(days) };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    return { kind: "ready", data: await loadVideoStats(token, days), email: session.email };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      kind: "error",
      code: message === "invalid_grant" ? "invalid_grant" : "api",
      message,
      email: session.email,
    };
  }
}
