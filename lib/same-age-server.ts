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

/** The reach rows for these uploads, or an empty list when the report could not be read. */
async function reachDays(
  token: string,
  videos: SameAgeVideo[],
  warnings: string[],
): Promise<ReachVideoDay[]> {
  if (videos.length === 0) return [];
  const reach = await loadReach(token).catch((e: unknown) => {
    warnings.push(`reach: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  if (!reach) return [];
  if (reach.state !== "ok") {
    warnings.push(`reach: ${reach.state}${reach.error ? ` (${reach.error})` : ""}`);
    return [];
  }
  const wanted = new Set(videos.map((v) => v.id));
  return reach.videoDays.filter((row) => wanted.has(row.videoId));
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
  return buildSameAge({ videos, analytics, reach, asOf: analyticsEnd(), warnings });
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
  const videos: SameAgeVideo[] = titles.slice(0, limit).map((title, i) => ({
    id: `mock${i}`,
    title,
    publishedAt: new Date(now - (2 + i * 6) * 86_400_000 - 6 * 3_600_000).toISOString(),
  }));
  const analytics: AnalyticsVideoDay[] = [];
  const reach: ReachVideoDay[] = [];
  videos.forEach((video, i) => {
    const pubDay = ptDay(new Date(video.publishedAt));
    const base = [435, 318, 262, 214, 176, 140][i] ?? 120;
    for (let age = 1; age <= 3; age++) {
      const day = addDays(pubDay, age - 1);
      const views = Math.round(base * Math.pow(0.82, age - 1) * (1 + i * 0.18));
      analytics.push({
        videoId: video.id,
        day,
        views,
        avgViewSec: 233 - i * 8 + age * 4,
        avgViewPct: 30.1 - i * 1.4 + age * 1.2,
      });
      const impressions = Math.round(views * (16 + i * 3));
      const ctr = 3 + i * 0.4 - (age - 1) * 0.3;
      reach.push({ videoId: video.id, date: day, impressions, clicks: Math.round((impressions * ctr) / 100), ctr });
    }
  });
  return buildSameAge({ videos, analytics, reach, asOf, mock: true, warnings: [] });
}
