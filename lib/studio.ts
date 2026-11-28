/**
 * YouTube Analytics API v2 (+ Reporting API status) for the channel owner.
 * Server-side only. Everything is read-only.
 */
import { getSession, googleConfig, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";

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
  const end = addDays(new Date(), -1); // Analytics data lags ~1-2 days
  const range = { end: dayStr(end), start28: dayStr(addDays(end, -27)), start365: dayStr(addDays(end, -364)) };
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
export const REPORT_TYPE = "channel_basic_a2";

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

export async function createReportingJob(token: string): Promise<void> {
  const res = await fetch(`${REPORTING}/jobs`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ reportTypeId: REPORT_TYPE, name: "microfilm-dashboard channel basic" }),
    cache: "no-store",
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(j.error?.message || `HTTP ${res.status}`);
  }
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
    grant: { hoursAll, hoursShorts, hoursLong: hoursAll - hoursShorts, split: true },
    reporting: { state: "none", jobs: [], reportsAvailable: 0 },
    warnings: [],
  };
}

// ---------- entry point for the page ----------

export async function getStudioState(): Promise<StudioState> {
  if (studioMock()) return { kind: "mock", data: mockStudio() };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  const session = await getSession();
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
