/**
 * The home page follows the channel picked in the header.
 *
 * Three sources, in this order:
 *   1. YouTube Analytics with the active channel's own token (from the account vault, so
 *      no GOOGLE_REFRESH_TOKEN is needed). Every number on the page is that channel's.
 *   2. The Sheet, but only when the active channel IS the Sheet's channel and Analytics
 *      could not answer.
 *   3. An empty "new channel" state. Never another channel's numbers.
 *
 * The Analytics answer is cached (memory + KV) so opening the page does not spend quota:
 * one batch per channel per HOME_CACHE_MINUTES.
 */
import { cookies } from "next/headers";
import { ACCOUNTS_COOKIE, unsealVault } from "@/lib/accounts";
import { getAudience, type AudienceData, type AudienceRow } from "@/lib/audience";
import { EARLY_HOURS, EARLY_SUBS, FULL_HOURS, FULL_SUBS, PERIODS_PER_YEAR, paceNeeded } from "@/lib/derive";
import { getSession, refreshAccessToken } from "@/lib/google-auth";
import { HOME_CACHE_MINUTES, SHEET_CHANNEL_ID } from "@/lib/config";
import { kvCommand, kvConfig } from "@/lib/keyword-cache";
import { resolveOwnChannel, type OwnChannel } from "@/lib/own-channel";
import { getDashboardData } from "@/lib/sheets";
import type { DashboardData, LogRow, ThresholdRow, VideoRow } from "@/lib/parse";

export type HomeKind = "analytics" | "sheet" | "empty";

export interface HomeChannel {
  id: string;
  title: string;
}

export interface HomePayload {
  kind: HomeKind;
  channel: HomeChannel | null;
  data: DashboardData | null;
  audience: AudienceData | null;
  /** Extra line the shell shows under the source badge (Arabic; null when nothing to add). */
  note: string | null;
}

const ANALYTICS = "https://youtubeanalytics.googleapis.com/v2/reports";
const API = "https://www.googleapis.com/youtube/v3";
const CACHE_KEY = (id: string) => `home:v1:${id}`;
const TTL_SECONDS = Math.max(5, HOME_CACHE_MINUTES) * 60;

const memory = new Map<string, { at: number; payload: HomePayload }>();

const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86400_000);

async function query(token: string, params: Record<string, string>): Promise<Record<string, string | number>[]> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  const res = await fetch(`${ANALYTICS}?${qs.toString()}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const json = (await res.json().catch(() => ({}))) as {
    columnHeaders?: { name: string }[];
    rows?: (string | number)[][];
  };
  const names = (json.columnHeaders ?? []).map((c) => c.name);
  return (json.rows ?? []).map((row) => Object.fromEntries(row.map((v, i) => [names[i], v])));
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

/* ------------------------------------------------------------------ analytics */

interface LiveAnswer {
  data: DashboardData;
  audience: AudienceData;
}

async function loadAnalytics(token: string, channel: OwnChannel): Promise<LiveAnswer | null> {
  const end = addDays(new Date(), -1); // Analytics lags 1-2 days
  const win28 = { startDate: dayStr(addDays(end, -27)), endDate: dayStr(end) };
  const win365 = { startDate: dayStr(addDays(end, -364)), endDate: dayStr(end) };

  const [daily, content28, content365, countries, ageRows, videoRows, chan] = await Promise.all([
    query(token, {
      ...win28,
      dimensions: "day",
      metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost",
      sort: "day",
    }),
    query(token, { ...win28, dimensions: "creatorContentType", metrics: "views,estimatedMinutesWatched" }),
    query(token, { ...win365, dimensions: "creatorContentType", metrics: "views,estimatedMinutesWatched" }),
    query(token, { ...win28, dimensions: "country", metrics: "views,estimatedMinutesWatched", sort: "-views", maxResults: "10" }),
    query(token, { ...win28, dimensions: "ageGroup,gender", metrics: "viewerPercentage" }),
    query(token, {
      ...win28,
      dimensions: "video",
      metrics: "views,estimatedMinutesWatched,averageViewDuration",
      sort: "-views",
      maxResults: "8",
    }),
    apiGet<{ items?: { id?: string; snippet?: { title?: string }; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] }>(
      `${API}/channels?part=snippet,statistics&mine=true`,
      token,
    ),
  ]);

  // No daily rows and no videos: the channel exists but has nothing to show yet.
  if (daily.length === 0 && videoRows.length === 0) return null;

  const rows: LogRow[] = daily.map((r) => ({
    date: String(r.day),
    dateISO: String(r.day),
    views28: n(r.views),
    hours28: n(r.estimatedMinutesWatched) / 60,
    hoursLong28: null,
    subscribers: null,
    views48: null,
    shortsViews: null,
    longViews: null,
    longCtr: null,
  }));

  const hoursOf = (list: Record<string, string | number>[], long: boolean) =>
    list
      .filter((r) => (String(r.creatorContentType) === "SHORTS") !== long)
      .reduce((sum, r) => sum + n(r.estimatedMinutesWatched) / 60, 0);

  const viewsOf = (list: Record<string, string | number>[], long: boolean) =>
    list
      .filter((r) => (String(r.creatorContentType) === "SHORTS") !== long)
      .reduce((sum, r) => sum + n(r.views), 0);

  const hours28 = rows.reduce((s, r) => s + (r.hours28 ?? 0), 0);
  const hoursLong28 = content28.length ? hoursOf(content28, true) : null;
  const hoursShorts28 = content28.length ? hoursOf(content28, false) : null;
  const hours12All = content365.length ? hoursOf(content365, true) + hoursOf(content365, false) : null;
  const hours12Long = content365.length ? hoursOf(content365, true) : null;
  const longShare = hoursLong28 !== null && hours28 > 0 ? hoursLong28 / hours28 : null;

  const subsRaw = chan?.items?.[0]?.statistics;
  const subscribers = subsRaw && !subsRaw.hiddenSubscriberCount ? n(subsRaw.subscriberCount) : null;
  const title = chan?.items?.[0]?.snippet?.title || channel.title || "";

  // Subscribers per day, walked back from today's total with the gained/lost series.
  if (subscribers !== null) {
    let running = subscribers;
    for (let i = rows.length - 1; i >= 0; i--) {
      rows[i].subscribers = Math.max(0, Math.round(running));
      running -= (n(daily[i]?.subscribersGained) - n(daily[i]?.subscribersLost));
    }
  }

  // A per-day long-form split is not something Analytics returns, so each day carries its
  // share of the 28-day split (the page says so in the note).
  if (longShare !== null) {
    for (const row of rows) row.hoursLong28 = (row.hours28 ?? 0) * longShare;
  }
  for (let i = 0; i < rows.length; i++) {
    rows[i].views48 = rows.slice(Math.max(0, i - 1), i + 1).reduce((s, r) => s + (r.views28 ?? 0), 0);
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
      const avgSec = n(r.averageViewDuration);
      videos.push({
        title: titles[String(r.video)] || String(r.video),
        kind: avgSec > 0 && avgSec < 65 ? "short" : "long",
        views: n(r.views),
        note: `${Math.round(n(r.estimatedMinutesWatched) / 60)} ساعة مشاهدة`,
      });
    }
  }

  const views28 = rows.reduce((s, r) => s + (r.views28 ?? 0), 0);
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

  const notes = [
    "الأرقام دي من YouTube Analytics مباشرة للقناة المختارة فوق، آخر 28 يوم.",
    "ساعات الفيديوهات الطويلة مقسومة بنسبة آخر 28 يوم (يوتيوب مابيرجّعش تقسيم يومي).",
  ];

  const data: DashboardData = {
    metrics: {
      subscribers,
      views28,
      hours28,
      hoursLong28,
      views48: rows.slice(-2).reduce((s, r) => s + (r.views28 ?? 0), 0),
      shortsViews: content28.length ? viewsOf(content28, false) : null,
      longViews: content28.length ? viewsOf(content28, true) : null,
      longCtr: null,
      updatedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
    },
    thresholds,
    topics: [],
    videos,
    competitors: [],
    log: rows,
    notes,
    meta: {
      source: "analytics",
      fetchedAt: new Date().toISOString(),
      sheetId: "",
      tabs: { summary: false, topics: false, videos: false, competitors: false, log: false },
    },
  };

  // Audience: the same three blocks the Sheet tab used to feed, now from the API.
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
    data,
    audience: { rows: audienceRows, source: "api", asOf: dayStr(end) },
  };
}

/* ------------------------------------------------------------------ cache */

async function readCache(channelId: string): Promise<HomePayload | null> {
  const hit = memory.get(channelId);
  if (hit && Date.now() - hit.at < TTL_SECONDS * 1000) return hit.payload;
  if (!kvConfig()) return null;
  try {
    const raw = await kvCommand(["GET", CACHE_KEY(channelId)]);
    if (typeof raw !== "string" || !raw) return null;
    const parsed = JSON.parse(raw) as { at: number; payload: HomePayload };
    if (!parsed?.payload || Date.now() - parsed.at > TTL_SECONDS * 1000) return null;
    memory.set(channelId, { at: parsed.at, payload: parsed.payload });
    return parsed.payload;
  } catch {
    return null;
  }
}

async function writeCache(channelId: string, payload: HomePayload): Promise<void> {
  const at = Date.now();
  memory.set(channelId, { at, payload });
  if (!kvConfig()) return;
  try {
    await kvCommand(["SET", CACHE_KEY(channelId), JSON.stringify({ at, payload }), "EX", String(TTL_SECONDS)]);
  } catch {
    /* memory still serves this instance */
  }
}

/* ------------------------------------------------------------------ entry */

/**
 * What the home page should show right now.
 *
 * `channel` is the one picked in the header (or the detected owner channel, or none for a
 * visitor who has not signed in).
 */
export async function getHomePayload(): Promise<HomePayload> {
  let active: OwnChannel | null = null;
  try {
    active = await resolveOwnChannel();
  } catch {
    active = null;
  }

  // No channel known at all: a public visitor gets the Sheet, exactly as before.
  if (!active?.id) {
    return {
      kind: "sheet",
      channel: null,
      data: await getDashboardData(),
      audience: await getAudience(),
      note: null,
    };
  }

  const channel: HomeChannel = { id: active.id, title: active.title };
  const isSheetChannel = active.id === SHEET_CHANNEL_ID;

  const cached = await readCache(active.id);
  if (cached) return { ...cached, channel };

  const token = await tokenForChannel(active.id);
  if (token) {
    const live = await loadAnalytics(token, active).catch(() => null);
    if (live) {
      const payload: HomePayload = {
        kind: "analytics",
        channel,
        data: live.data,
        audience: live.audience,
        note: "الأرقام دي من YouTube Analytics مباشرة للقناة المختارة فوق.",
      };
      await writeCache(active.id, payload);
      return payload;
    }
  }

  // Analytics could not answer. The Sheet belongs to one channel only, so it is shown
  // only for that channel.
  if (isSheetChannel) {
    return {
      kind: "sheet",
      channel,
      data: await getDashboardData(),
      audience: await getAudience(),
      note: token ? "يوتيوب مارجّعش أرقام للقناة دي دلوقتي، فبنعرض أرقام الشيت." : null,
    };
  }

  return { kind: "empty", channel, data: null, audience: null, note: null };
}
