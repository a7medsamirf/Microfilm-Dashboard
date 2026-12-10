/**
 * أرقام القناة من YouTube Analytics، متخزّنة لكل قناة.
 *
 * This is the only source of numbers left. It reads, for the channel picked in the
 * header, with that channel's own token (from the account vault, so no
 * GOOGLE_REFRESH_TOKEN is needed):
 *   - 28 days of views / watch hours / subscribers gained-lost, per day
 *   - the 28-day and 365-day Shorts vs long-form split
 *   - top videos of the 28 days
 *   - countries and age/gender of the audience
 *
 * The answer is cached (memory + KV) so opening a page does not spend Analytics
 * quota: one batch per channel per HOME_CACHE_MINUTES. Nothing is ever stored as a
 * substitute answer: when Analytics does not answer, the caller gets null and says so.
 */
import { cookies } from "next/headers";
import { ACCOUNTS_COOKIE, unsealVault } from "@/lib/accounts";
import { EMPTY_AUDIENCE, type AudienceData, type AudienceRow } from "@/lib/audience";
import { HOME_CACHE_MINUTES } from "@/lib/config";
import {
  kindFromContentType,
  kindFromDuration,
  splitForVideos,
  type ContentKind,
} from "@/lib/content-split";
import { EARLY_SUBS, FULL_HOURS, FULL_SUBS, PERIODS_PER_YEAR, paceNeeded } from "@/lib/derive";
import { getSession, refreshAccessToken } from "@/lib/google-auth";
import { kvCommand, kvConfig } from "@/lib/keyword-cache";
import type { LogDay } from "@/lib/log-store";
import type { ChannelMetrics, ThresholdRow, VideoRow } from "@/lib/types";
import { classifyVideos } from "@/lib/video-kind";
import { getVideos, ytConfigured } from "@/lib/youtube";
import { currentSession } from "@/lib/access";

const ANALYTICS = "https://youtubeanalytics.googleapis.com/v2/reports";
const API = "https://www.googleapis.com/youtube/v3";
// v4: the v3 answers carry the split that trusted the channel-wide creatorContentType answer
// (100% Shorts), and a deploy must not keep serving that for the length of the cache.
const CACHE_KEY = (id: string) => `home:v4:${id}`;
const TTL_SECONDS = Math.max(5, HOME_CACHE_MINUTES) * 60;

const memory = new Map<string, { at: number; core: AnalyticsCore }>();

const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86400_000);

export interface AnalyticsCore {
  metrics: ChannelMetrics;
  thresholds: ThresholdRow[];
  videos: VideoRow[];
  /** The 28 days Analytics returned, one entry per day. */
  days: LogDay[];
  audience: AudienceData;
  notes: string[];
  /** Last day the answer covers. */
  asOf: string;
  title: string;
}

/** Why there is no answer, in terms a screen can explain. */
export type AnalyticsFailure = "no_token" | "no_data";

/**
 * One Analytics query. `null` means YouTube did not answer, which is a different thing from
 * an answer with no rows: a refused split must never be read as «no Shorts».
 */
async function queryOr(
  token: string,
  params: Record<string, string>,
): Promise<Record<string, string | number>[] | null> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  try {
    const res = await fetch(`${ANALYTICS}?${qs.toString()}`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as {
      columnHeaders?: { name?: string }[];
      rows?: (string | number)[][];
    } | null;
    if (!json) return null;
    const names = (json.columnHeaders ?? []).map((c) => String(c.name ?? ""));
    return (json.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i], v])));
  } catch {
    return null;
  }
}

async function query(token: string, params: Record<string, string>): Promise<Record<string, string | number>[]> {
  return (await queryOr(token, params)) ?? [];
}

async function apiGet<T>(url: string, token: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ token */

/** An access token that can actually read this channel, or null. */
async function tokenForChannel(channelId: string): Promise<string | null> {
  const candidates: string[] = [];
  try {
    const jar = await cookies();
    const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
    const account = vault.accounts.find((a) => a.channels.some((c) => c.id === channelId));
    if (account?.rt) candidates.push(account.rt);
  } catch {
    /* no vault: fall through to the session */
  }
  try {
    const session = await getSession();
    const rt = session?.rt;
    if (rt && !candidates.includes(rt)) candidates.push(rt);
  } catch {
    /* no session */
  }

  for (const rt of candidates) {
    try {
      const token = await refreshAccessToken(rt);
      const who = await apiGet<{ items?: { id?: string }[] }>(`${API}/channels?part=id&mine=true`, token);
      // A token that reads a different channel would put another channel's numbers on the
      // page, which is the one thing this page must never do.
      if (who?.items?.[0]?.id === channelId) return token;
    } catch {
      /* try the next account */
    }
  }
  return null;
}

/* ------------------------------------------------------------------ labels */

const COUNTRY_AR: Record<string, string> = {
  EG: "مصر", SA: "السعودية", AE: "الإمارات", DZ: "الجزائر", IQ: "العراق", MA: "المغرب",
  SY: "سوريا", JO: "الأردن", KW: "الكويت", QA: "قطر", YE: "اليمن", LY: "ليبيا",
  SD: "السودان", TN: "تونس", PS: "فلسطين", LB: "لبنان", OM: "عمان", BH: "البحرين",
  MR: "موريتانيا", SO: "الصومال", DJ: "جيبوتي", KM: "جزر القمر", TR: "تركيا",
  US: "أمريكا", GB: "بريطانيا", DE: "ألمانيا", FR: "فرنسا", CA: "كندا", NL: "هولندا",
  SE: "السويد", ES: "إسبانيا", IT: "إيطاليا", RU: "روسيا", IN: "الهند", ID: "إندونيسيا",
  PK: "باكستان", BD: "بنغلاديش", BR: "البرازيل", NG: "نيجيريا", KE: "كينيا",
};

const countryLabel = (code: string) => COUNTRY_AR[code.toUpperCase()] ?? code.toUpperCase();

const ageLabel = (group: string) => group.replace(/^age/i, "").replace(/-$/, "+");

const GENDER_AR: Record<string, string> = { male: "ذكور", female: "إناث" };

/* ------------------------------------------------------------------ kinds */

/**
 * How many videos the type lookup covers in one answer.
 *
 * It has to cover every row of the 28-day video report (200, the Analytics page cap): the
 * Shorts/long-form card is built from these same types, and a video the lookup skipped would
 * drop out of that card's total while staying in the list beside it.
 */
const KIND_IDS = 200;
/** How many of the leftovers the no-quota /shorts check may ask about. */
const KIND_REDIRECT_IDS = 20;

/**
 * Short or long-form for each video id.
 *
 * The Data API's own length answers for a whole batch in one call (3 minutes or less is a
 * Short, the same rule the 48-hour strip uses). When there is no key, or a video is not in
 * the answer, /shorts/<id> answers for itself: YouTube serves that page for a Short and
 * redirects to /watch for anything else.
 */
async function videoKinds(ids: string[]): Promise<Map<string, ContentKind>> {
  const map = new Map<string, ContentKind>();
  const wanted = [...new Set(ids.filter(Boolean))].slice(0, KIND_IDS);
  if (wanted.length === 0) return map;

  if (ytConfigured()) {
    for (let i = 0; i < wanted.length; i += 50) {
      const found = await getVideos(wanted.slice(i, i + 50)).catch(() => []);
      for (const video of found) {
        const kind = kindFromDuration(video.durationSec);
        if (kind) map.set(video.id, kind);
      }
    }
  }

  const rest = wanted.filter((id) => !map.has(id)).slice(0, KIND_REDIRECT_IDS);
  if (rest.length) {
    const asked = await classifyVideos(rest).catch(() => new Map<string, ContentKind>());
    for (const [id, kind] of asked) map.set(id, kind);
  }
  return map;
}

/* ------------------------------------------------------------------ analytics */

async function loadAnalytics(token: string, channel: { id: string; title: string }): Promise<AnalyticsCore | null> {
  const end = addDays(new Date(), -1); // Analytics lags 1-2 days
  const win28 = { startDate: dayStr(addDays(end, -27)), endDate: dayStr(end) };
  const win365 = { startDate: dayStr(addDays(end, -364)), endDate: dayStr(end) };

  const [daily, types28, types365, perVideoRows, countries, ageRows, chan] = await Promise.all([
    query(token, {
      ...win28,
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      sort: "day",
    }),
    // `queryOr` here: a refused split is null, not an empty answer.
    queryOr(token, { ...win28, dimensions: "creatorContentType", metrics: "views,estimatedMinutesWatched" }),
    queryOr(token, { ...win365, dimensions: "creatorContentType", metrics: "views,estimatedMinutesWatched" }),
    // Every video of the 28 days: the split is rebuilt from these when the channel-wide
    // answer names no type, and each row in the list gets its own type from them.
    queryOr(token, {
      ...win28,
      dimensions: "video",
      metrics: "views,estimatedMinutesWatched,averageViewDuration",
      sort: "-views",
      maxResults: "200",
    }),
    query(token, { ...win28, dimensions: "country", metrics: "views,estimatedMinutesWatched", sort: "-views", maxResults: "10" }),
    query(token, { ...win28, dimensions: "ageGroup,gender", metrics: "viewerPercentage" }),
    apiGet<{ items?: { id?: string; snippet?: { title?: string }; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] }>(
      `${API}/channels?part=snippet,statistics&mine=true`,
      token,
    ),
  ]);

  const perVideo = perVideoRows ?? [];
  const videoRows = perVideo.slice(0, 8);

  // No daily rows and no videos: the channel exists but has nothing to show yet.
  if (daily.length === 0 && videoRows.length === 0) return null;

  // Short or long-form per video, from YouTube's own answer (length only as the last resort).
  const kinds = await videoKinds(perVideo.map((r) => String(r.video)));

  const hoursOfRows = (rows: Record<string, string | number>[]) =>
    rows.reduce((sum, r) => sum + n(r.estimatedMinutesWatched) / 60, 0);

  const days: LogDay[] = daily.map((r) => ({
    date: String(r.day),
    views: n(r.views),
    hours: n(r.estimatedMinutesWatched) / 60,
    hoursLong: null,
    subscribers: null,
  }));

  const rows28 = types28 ?? [];
  const rows365 = types365 ?? [];
  const long28 = rows28.filter((r) => kindFromContentType(r.creatorContentType) === "long");
  const long365 = rows365.filter((r) => kindFromContentType(r.creatorContentType) === "long");

  // Null when YouTube named no long-form row: the cards say so instead of showing the total
  // as if it were the long-form number.
  const hoursLong28 = long28.length ? hoursOfRows(long28) : null;
  const hours12All = rows365.length ? hoursOfRows(rows365) : null;
  const hours12Long = long365.length ? hoursOfRows(long365) : null;

  // The 28-day split, from the same per-video types the list below is typed with (`kinds`):
  // one source of truth for a video's type, so the doughnut and the list cannot disagree.
  // The channel-wide answer is only a fallback for when no video could be typed at all.
  const split = splitForVideos(
    perVideo.map((r) => ({ id: String(r.video), views: n(r.views) })),
    kinds,
    rows28.map((r) => ({ type: String(r.creatorContentType ?? ""), views: n(r.views) })),
  );

  const hours28 = days.reduce((s, d) => s + d.hours, 0);
  const longShare = hoursLong28 !== null && hours28 > 0 ? hoursLong28 / hours28 : null;

  const subsRaw = chan?.items?.[0]?.statistics;
  const subscribers = subsRaw && !subsRaw.hiddenSubscriberCount ? n(subsRaw.subscriberCount) : null;
  const title = chan?.items?.[0]?.snippet?.title || channel.title || "";

  // Subscribers per day, walked back from today's total with the gained/lost series.
  if (subscribers !== null) {
    let running = subscribers;
    for (let i = days.length - 1; i >= 0; i--) {
      days[i].subscribers = Math.max(0, Math.round(running));
      running -= n(daily[i]?.subscribersGained) - n(daily[i]?.subscribersLost);
    }
  }

  // A per-day long-form split is not something Analytics returns, so each day carries its
  // share of the 28-day split (the page says so in the note).
  if (longShare !== null) {
    for (const day of days) day.hoursLong = day.hours * longShare;
  }

  const videos: VideoRow[] = [];
  if (videoRows.length) {
    const ids = videoRows.map((v) => String(v.video)).join(",");
    const meta = await apiGet<{ items?: { id: string; snippet?: { title?: string } }[] }>(
      `${API}/videos?part=snippet&id=${ids}`,
      token,
    );
    const titles: Record<string, string> = {};
    meta?.items?.forEach((item) => (titles[item.id] = item.snippet?.title ?? item.id));
    for (const r of videoRows) {
      videos.push({
        title: titles[String(r.video)] || String(r.video),
        // YouTube's own type, never «average view under 65 seconds»: a 2-minute Short
        // watched for 70 seconds is still a Short.
        kind: kinds.get(String(r.video)) ?? "other",
        views: n(r.views),
        note: `${Math.round(n(r.estimatedMinutesWatched) / 60)} ساعة مشاهدة`,
      });
    }
  }

  const views28 = days.reduce((s, d) => s + d.views, 0);
  const hoursTarget12 = hours12Long ?? hours12All;
  const projected = hoursLong28 !== null ? Math.round(hoursLong28 * PERIODS_PER_YEAR) : null;

  const thresholds: ThresholdRow[] = [
    {
      key: "subs_full",
      labelAr: "المشتركين (1,000)",
      labelEn: "Subscribers (1,000)",
      current: subscribers,
      required: FULL_SUBS,
      ratio: subscribers !== null ? subscribers / FULL_SUBS : null,
    },
    {
      key: "hours_12m",
      labelAr: "ساعات الطويل (12 شهر)",
      labelEn: "Long-form hours (12 months)",
      current: hoursTarget12,
      required: FULL_HOURS,
      ratio: hoursTarget12 !== null ? hoursTarget12 / FULL_HOURS : null,
    },
    {
      key: "pace_28",
      labelAr: "ساعات الطويل (28 يوم)",
      labelEn: "Long-form hours (28 days)",
      current: hoursLong28,
      required: hoursLong28 !== null ? paceNeeded(hoursLong28) : null,
      ratio: hoursLong28 !== null && hoursLong28 > 0 ? 1 : null,
    },
    {
      key: "early_access",
      labelAr: "المشتركين (500)",
      labelEn: "Subscribers (500)",
      current: subscribers,
      required: EARLY_SUBS,
      ratio: subscribers !== null ? subscribers / EARLY_SUBS : null,
    },
    {
      key: "projection",
      labelAr: "متوقع في سنة",
      labelEn: "Projected in a year",
      current: projected,
      required: FULL_HOURS,
      ratio: projected !== null ? projected / FULL_HOURS : null,
    },
  ];

  const metrics: ChannelMetrics = {
    subscribers,
    views28,
    hours28,
    hoursLong28,
    views48: days.slice(-2).reduce((s, d) => s + d.views, 0),
    shortsViews: split ? split.shorts : null,
    longViews: split ? split.long : null,
    longCtr: null,
    updatedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
  };

  // Audience: countries, then age groups and gender.
  const audienceRows: AudienceRow[] = [];
  const countryViews = countries.reduce((s, r) => s + n(r.views), 0);
  for (const r of countries) {
    const share = countryViews > 0 ? n(r.views) / countryViews : 0;
    if (share > 0) audienceRows.push({ kind: "country", label: countryLabel(String(r.country)), share });
  }
  const ageMap = new Map<string, number>();
  const genderMap = new Map<string, number>();
  for (const r of ageRows) {
    const pct = n(r.viewerPercentage);
    const group = String(r.ageGroup);
    const gender = String(r.gender);
    ageMap.set(group, (ageMap.get(group) ?? 0) + pct);
    genderMap.set(gender, (genderMap.get(gender) ?? 0) + pct);
  }
  for (const [group, pct] of [...ageMap.entries()].sort()) {
    if (pct > 0) audienceRows.push({ kind: "age", label: ageLabel(group), share: pct / 100 });
  }
  for (const [gender, pct] of [...genderMap.entries()].sort()) {
    if (pct > 0) audienceRows.push({ kind: "gender", label: GENDER_AR[gender] ?? gender, share: pct / 100 });
  }

  return {
    metrics,
    thresholds,
    videos,
    days,
    audience: audienceRows.length ? { rows: audienceRows, source: "api", asOf: dayStr(end) } : EMPTY_AUDIENCE,
    notes: [
      "الأرقام دي من YouTube Analytics مباشرة للقناة المختارة فوق، آخر 28 يوم.",
      "ساعات الفيديوهات الطويلة مقسومة بنسبة آخر 28 يوم (يوتيوب مابيرجّعش تقسيم يومي).",
      // Only when YouTube could not type some of the videos: the split then counts the ones
      // it knows and says so, instead of quietly presenting a partial total as the whole.
      ...(split && split.unknown > 0
        ? [
            `تقسيم الشورتس والطويل متحسب على الفيديوهات اللي يوتيوب حدد نوعها؛ فيه ${Math.round(
              split.unknown,
            )} مشاهدة لفيديوهات من غير نوع معروف ومش داخلة في الرقم.`,
          ]
        : []),
    ],
    asOf: dayStr(end),
    title,
  };
}

/* ------------------------------------------------------------------ cache */

async function readCache(channelId: string): Promise<AnalyticsCore | null> {
  const hit = memory.get(channelId);
  if (hit && Date.now() - hit.at < TTL_SECONDS * 1000) return hit.core;
  if (!kvConfig()) return null;
  try {
    const raw = await kvCommand(["GET", CACHE_KEY(channelId)]);
    if (typeof raw !== "string" || !raw) return null;
    const parsed = JSON.parse(raw) as { at: number; core: AnalyticsCore };
    if (!parsed?.core || Date.now() - parsed.at > TTL_SECONDS * 1000) return null;
    memory.set(channelId, { at: parsed.at, core: parsed.core });
    return parsed.core;
  } catch {
    return null;
  }
}

async function writeCache(channelId: string, core: AnalyticsCore): Promise<void> {
  const at = Date.now();
  memory.set(channelId, { at, core });
  if (!kvConfig()) return;
  try {
    await kvCommand(["SET", CACHE_KEY(channelId), JSON.stringify({ at, core }), "EX", String(TTL_SECONDS)]);
  } catch {
    /* memory still serves this instance */
  }
}

/** Drop the cached answer for one channel (or every channel), so the refresh button means it. */
export async function forgetAnalyticsCache(channelId?: string | null): Promise<void> {
  if (channelId) memory.delete(channelId);
  else memory.clear();
  if (!channelId || !kvConfig()) return;
  try {
    await kvCommand(["DEL", CACHE_KEY(channelId)]);
  } catch {
    /* the TTL still clears it */
  }
}

/* ------------------------------------------------------------------ entry */

export interface AnalyticsAnswer {
  core: AnalyticsCore | null;
  reason: AnalyticsFailure | null;
  cached: boolean;
}

/** This channel's numbers right now: cached answer, else one Analytics batch. */
export async function getAnalyticsCore(channel: { id: string; title: string }): Promise<AnalyticsAnswer> {
  if (!channel?.id) return { core: null, reason: "no_token", cached: false };

  // His numbers answer only to a session. Checked before the cache, so a visitor with no
  // session cannot read yesterday's copy either: the stored answer is a speed-up for the
  // owner, never a public snapshot.
  const session = await currentSession();
  if (!session) return { core: null, reason: "no_token", cached: false };

  const cached = await readCache(channel.id);
  if (cached) return { core: cached, reason: null, cached: true };

  const token = await tokenForChannel(channel.id);
  if (!token) return { core: null, reason: "no_token", cached: false };

  const core = await loadAnalytics(token, channel).catch(() => null);
  if (!core) return { core: null, reason: "no_data", cached: false };

  await writeCache(channel.id, core);
  return { core, reason: null, cached: false };
}
