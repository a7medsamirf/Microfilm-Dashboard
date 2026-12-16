/**
 * نفس العمر: بيقرا الأرقام اللي الجدول محتاجها، ومابيحسبش حاجة بنفسه.
 *
 * Two sources, both APIs he is already authorised for:
 *
 *  1. YouTube Analytics, one query: `dimensions=video,day` filtered to the uploads on the
 *     table. That gives views, average view duration and average view percentage for each
 *     video on each of its first days. Several video ids go into one filter (the Analytics
 *     docs allow a multi-value `video` filter, and allow it to be a dimension at the same
 *     time), so six uploads cost one request, not eighteen.
 *  2. The reach report (lib/studio), which already parses thumbnail impressions and CTR
 *     per video per day. The same-age table reads the per-day rows out of it.
 *
 * Every number that is missing stays missing: a day the calendar has not reached is
 * "too_young", a day Analytics has not answered for is "not_yet", and neither becomes a
 * zero. The one thing this panel must never do is make an upload look dead because a
 * report was late.
 */
import { demoWithoutSession } from "@/lib/access";
import { tokenKey } from "@/lib/cache-key";
import { getSession, googleConfig, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { addDays, analyticsEnd, dayDiff, ptDay } from "@/lib/pt";
import { buildSameAge, type AnalyticsVideoDay, type ReachVideoDay, type SameAgeTable, type SameAgeVideo } from "@/lib/same-age";
import { loadReach } from "@/lib/studio";
import { getChannelUploads, resolveChannelId } from "@/lib/youtube";

/** How many uploads the table compares. His own report compares four; six leaves a month of work visible. */
export const SAME_AGE_LIMIT = 6;
/** A comparison across more than three months is not a comparison, so the list stops there. */
export const SAME_AGE_MAX_SPAN_DAYS = 90;

const ANALYTICS = "https://youtubeanalytics.googleapis.com/v2/reports";
/** Analytics caps a page at 200 rows; six uploads over a quarter is well inside five pages. */
const PAGE = 200;
const MAX_PAGES = 5;
const TTL_MS = 5 * 60_000;

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

const METRICS = "views,averageViewDuration,averageViewPercentage";
/** If YouTube refuses the wider set, the same-age table still works on views alone. */
const CORE_METRICS = "views";

interface Report {
  columnHeaders?: { name: string }[];
  rows?: (string | number)[][];
  error?: { message?: string };
}

async function query(token: string, params: Record<string, string>): Promise<Record<string, string | number>[]> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  const res = await fetch(`${ANALYTICS}?${qs}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Report;
  if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
  const names = (json.columnHeaders ?? []).map((c) => c.name);
  return (json.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i], v])));
}

/**
 * The uploads to compare: the newest `limit`, all of them published inside the span.
 *
 * The uploads playlist, not search.list: one cheap channels.list for the playlist id and
 * one playlistItems page, against 100 quota units for a search.
 */
async function recentUploads(limit: number, warnings: string[]): Promise<SameAgeVideo[]> {
  const channelId = await resolveChannelId().catch(() => null);
  if (!channelId) return [];
  const uploads = await getChannelUploads(channelId, Math.max(limit + 2, 10)).catch(() => []);
  const withDates = uploads.filter((v) => v.publishedAt && !Number.isNaN(new Date(v.publishedAt).getTime()));
  if (withDates.length === 0) return [];

  const asOf = analyticsEnd();
  const fresh = withDates.filter((v) => dayDiff(ptDay(new Date(v.publishedAt)), asOf) <= SAME_AGE_MAX_SPAN_DAYS);
  if (fresh.length < withDates.length) {
    warnings.push(
      `some uploads are older than ${SAME_AGE_MAX_SPAN_DAYS} days and are not in the comparison`,
    );
  }
  return fresh.slice(0, limit).map((v) => ({
    id: v.id,
    title: v.title,
    publishedAt: v.publishedAt,
    thumbnail: v.thumbnail,
    durationSec: v.durationSec,
  }));
}

/** Views, average view duration and share watched, per video per day, for those uploads. */
async function analyticsDays(
  token: string,
  videos: SameAgeVideo[],
  warnings: string[],
): Promise<AnalyticsVideoDay[]> {
  if (videos.length === 0) return [];
  const asOf = analyticsEnd();
  const pubDays = videos.map((v) => ptDay(new Date(v.publishedAt)));
  const oldest = pubDays.reduce((min, d) => (d < min ? d : min), asOf);
  const win = { startDate: oldest, endDate: asOf };
  const filter = `video==${videos.map((v) => v.id).join(",")}`;

  const out: AnalyticsVideoDay[] = [];
  let metrics = METRICS;
  // `video` is only a supported dimension when the video filter carries several values
  // (Analytics allows a multi-value filter to be a dimension too). With a single upload the
  // day rows are already unambiguous, so the query asks for `day` alone.
  const multi = videos.length > 1;
  const dimensions = multi ? "video,day" : "day";
  const onlyVideo = multi ? "" : videos[0].id;
  for (let page = 0; page < MAX_PAGES; page++) {
    try {
      const rows = await query(token, {
        ...win,
        dimensions,
        filters: filter,
        metrics,
        sort: "day",
        maxResults: String(PAGE),
        startIndex: String(page * PAGE + 1),
      });
      for (const row of rows) {
        out.push({
          videoId: multi ? String(row.video) : onlyVideo,
          day: String(row.day),
          views: num(row.views),
          avgViewSec: num(row.averageViewDuration),
          avgViewPct: num(row.averageViewPercentage),
        });
      }
      if (rows.length < PAGE) break;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // A refused metric combination must not empty the table: retry the page on views.
      if (metrics !== CORE_METRICS) {
        metrics = CORE_METRICS;
        warnings.push(`same-age: ${message} (retried with views only)`);
        page -= 1;
        continue;
      }
      warnings.push(`same-age: ${message}`);
      break;
    }
  }
  return out;
}

/**
 * The reach rows for these uploads, plus what the report covered.
 *
 * The window matters as much as the rows: the click rate arrives days late and the report
 * only keeps a stretch of days, so "no CTR for day 3" is usually the report not reaching
 * that far rather than a fault. The panel repeats the window so it reads as a limit, not a
 * broken cell.
 */
async function reachDays(
  token: string,
  videos: SameAgeVideo[],
  warnings: string[],
): Promise<{ rows: ReachVideoDay[]; info: { state: string; from: string | null; to: string | null } | null }> {
  if (videos.length === 0) return { rows: [], info: null };
  const reach = await loadReach(token).catch((e: unknown) => {
    warnings.push(`reach: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  if (!reach) return { rows: [], info: null };
  const info = { state: reach.state, from: reach.window?.from ?? null, to: reach.window?.to ?? null };
  if (reach.state !== "ok") {
    warnings.push(`reach: ${reach.state}${reach.error ? ` (${reach.error})` : ""}`);
    return { rows: [], info };
  }
  const wanted = new Set(videos.map((v) => v.id));
  return { rows: reach.videoDays.filter((row) => wanted.has(row.videoId)), info };
}

export type SameAgeState =
  | { kind: "mock"; data: SameAgeTable }
  | { kind: "setup"; hasClient: boolean; hasOwner: boolean }
  | { kind: "signin" }
  | { kind: "ready"; data: SameAgeTable; email: string }
  | { kind: "error"; code: string; message: string; email: string };

async function load(token: string, limit: number): Promise<SameAgeTable> {
  const warnings: string[] = [];
  const videos = await recentUploads(limit, warnings);
  const [analytics, reach] = await Promise.all([
    analyticsDays(token, videos, warnings),
    reachDays(token, videos, warnings),
  ]);
  return buildSameAge({
    videos,
    analytics,
    reach: reach.rows,
    reachInfo: reach.info,
    asOf: analyticsEnd(),
    warnings,
  });
}

/** One answer per channel per five minutes: the home page asks for this panel on every visit. */
const memo = new Map<string, { at: number; value: SameAgeTable }>();

export async function getSameAgeState(limit = SAME_AGE_LIMIT): Promise<SameAgeState> {
  // No session, no numbers: demo data stands in only in local development.
  const session = await getSession().catch(() => null);
  if (!session && !demoWithoutSession()) return { kind: "signin" };
  if (studioMock()) return { kind: "mock", data: mockSameAge(limit) };
  const cfg = googleConfig();
  if (!cfg.ready) return { kind: "setup", hasClient: cfg.hasClient, hasOwner: cfg.hasOwner };
  if (!session) return { kind: "signin" };
  const rt = refreshTokenFor(session);
  if (!rt) return { kind: "error", code: "no_refresh", message: "no_refresh", email: session.email };
  try {
    const token = await refreshAccessToken(rt);
    const key = `${tokenKey(token)}:${limit}`;
    const hit = memo.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return { kind: "ready", data: hit.value, email: session.email };
    const data = await load(token, limit);
    memo.set(key, { at: Date.now(), value: data });
    return { kind: "ready", data, email: session.email };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { kind: "error", code: message === "invalid_grant" ? "invalid_grant" : "api", message, email: session.email };
  }
}

/** Fixture for local development and demos only (YOUTUBE_MOCK=1). */
export function mockSameAge(limit = SAME_AGE_LIMIT): SameAgeTable {
  const now = Date.now();
  const asOf = analyticsEnd();
  const titles = [
    "طائرة القروش: رحلة اختفت في نص المحيط",
    "الحي اللي دخلته حاجة مش من الزمن ده",
    "٣٠ يوم في مدينة من غير شمس",
    "دخلوا المدينة الموبوءة يدوروا على علاج",
    "المصعد اللي حبسهم مع زومبي",
    "الجزيرة اللي كل اللي فيها متهم",
  ];
  // The newest upload went up today, so it has no finished day: the panel should abstain
  // on it rather than invent a reading. The rest are spaced so each of the four readings
  // shows up once, which is what makes the fixture worth looking at.
  const shape = [
    { views: 0, ctr: 0 }, // 0: too early
    { views: 0.5, ctr: 1.6 }, // 1: clicks high, views low -> distribution
    { views: 1.75, ctr: 0.55 }, // 2: views high, clicks low -> title and thumbnail
    { views: 1.3, ctr: 1.3 }, // 3: both fine
    { views: 0.55, ctr: 0.6 }, // 4: both weak
    { views: 1.3, ctr: 1.1 }, // 5: both fine
  ];
  const BASE_VIEWS = 300;
  const BASE_CTR = 3.2;

  const videos: SameAgeVideo[] = titles.slice(0, limit).map((title, i) => ({
    id: `mock${i}`,
    title,
    publishedAt: new Date(now - (i === 0 ? 0.4 : 2 + (i - 1) * 6) * 86_400_000).toISOString(),
  }));

  const analytics: AnalyticsVideoDay[] = [];
  const reach: ReachVideoDay[] = [];
  videos.forEach((video, i) => {
    const factors = shape[i] ?? shape[shape.length - 1];
    if (factors.views === 0) return; // nothing reported yet
    const pubDay = ptDay(new Date(video.publishedAt));
    for (let age = 1; age <= 3; age++) {
      const day = addDays(pubDay, age - 1);
      const views = Math.round(BASE_VIEWS * factors.views * Math.pow(0.82, age - 1));
      analytics.push({
        videoId: video.id,
        day,
        views,
        avgViewSec: Math.round(233 + age * 4),
        avgViewPct: Math.round((30 + age * 1.2) * 10) / 10,
      });
      // The reach report lags, so the newest day of one video is left without a click rate
      // on purpose: the fixture has to show that state too, not just the happy one.
      if (!(i === 5 && age === 3)) {
        const impressions = Math.round(views * 16);
        const ctr = Math.round((BASE_CTR * factors.ctr - (age - 1) * 0.2) * 100) / 100;
        reach.push({ videoId: video.id, date: day, impressions, clicks: Math.round((impressions * ctr) / 100), ctr });
      }
    }
  });

  return buildSameAge({
    videos,
    analytics,
    reach,
    reachInfo: { state: "ok", from: addDays(asOf, -20), to: addDays(asOf, -1) },
    asOf,
    mock: true,
    warnings: [],
  });
}
