/**
 * YouTube Data API v3 client (server-side only).
 *
 * Env:
 *   YOUTUBE_API_KEY        required for every live feature here
 *   YOUTUBE_CHANNEL_ID     optional override: the channel's UC... id
 *   YOUTUBE_CHANNEL_HANDLE optional fallback: @handle, resolved through the API
 *   YOUTUBE_MOCK=1         local dev: serve fixture data, no network calls
 *
 * The owner's channel is detected from his Google session (channels.list?mine=true)
 * when no id is set in env; see lib/own-channel.ts for the full order.
 *
 * Everything degrades to `null` / empty lists so pages can show the
 * Arabic setup card instead of breaking.
 */

import * as mock from "./youtube-mock";
import { resolveOwnChannel, type OwnChannel } from "./own-channel";

export interface YtVideo {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string; // ISO
  views: number;
  likes: number | null;
  comments: number | null;
  durationSec: number;
  thumbnail: string;
  description?: string;
  tags?: string[];
  /** YouTube's own topic categories for the video (from topicDetails). */
  topics?: string[];
}

export interface YtChannel {
  id: string;
  title: string;
  handle: string;
  subscribers: number;
  views: number;
  videoCount: number;
  publishedAt: string;
  thumbnail: string;
}

export interface TrendingBundle {
  query: string;
  videos: YtVideo[];
}

const API = "https://www.googleapis.com/youtube/v3";
const KEY = (process.env.YOUTUBE_API_KEY || "").trim();
const USE_MOCK = process.env.YOUTUBE_MOCK === "1";

/** True when live YouTube features can run (real key or explicit mock mode). */
export function ytConfigured(): boolean {
  return USE_MOCK || KEY.length > 0;
}

export function ytMocked(): boolean {
  return USE_MOCK;
}

const UA = "microfilm-dashboard/1.0 (+https://microfilm-dashboard.vercel.app)";

/** Why a YouTube call failed, in terms a screen can explain. */
export type YtErrorCode =
  | "no_key"
  | "quota"
  | "key"
  | "disabled"
  | "forbidden"
  | "not_found"
  | "network"
  | "http"
  /** Our own daily search budget, not Google's error. */
  | "budget";
export interface YtError {
  code: YtErrorCode;
  status?: number;
  /** Google's own reason string, e.g. quotaExceeded. */
  reason?: string;
  /** Google's own message. Shown to the owner, never to the public. */
  message?: string;
}
export interface YtResult<T> {
  data: T | null;
  error: YtError | null;
}

/** When the daily quota comes back: midnight in Pacific time (YouTube resets there). */
export function nextQuotaReset(now = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(now));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const minutesLeft = 24 * 60 - (hour * 60 + minute);
  return new Date(now + minutesLeft * 60_000).toISOString();
}

/**
 * Once YouTube says the quota is gone, remember it until the Pacific reset so the
 * dashboard stops spending calls it knows will fail. Per server instance.
 */
let quotaExhaustedAt: number | null = null;

export function quotaState(): { exhausted: boolean; resetsAt: string | null } {
  if (quotaExhaustedAt === null) return { exhausted: false, resetsAt: null };
  const resetsAt = nextQuotaReset(quotaExhaustedAt);
  if (Date.now() >= Date.parse(resetsAt)) {
    quotaExhaustedAt = null;
    return { exhausted: false, resetsAt: null };
  }
  return { exhausted: true, resetsAt };
}

/** Remember that today's quota is gone, so later calls fail fast with a clear reason. */
export function markQuotaExhausted(): void {
  quotaExhaustedAt = Date.now();
}

/** The shape Google answers with when the daily quota is gone (mock mode reuses it). */
function mockQuotaError(): YtError {
  return {
    code: "quota",
    status: 403,
    reason: "quotaExceeded",
    message: "The request cannot be completed because you have exceeded your quota.",
  };
}

/** A plain API failure, for checking what a page says when YouTube breaks. */
function mockHttpError(): YtError {
  return { code: "http", status: 500, reason: "backendError", message: "Backend Error" };
}

/** Test hook. */
export function clearQuotaState(): void {
  quotaExhaustedAt = null;
}

function errorCode(status: number, reason: string): YtErrorCode {
  if (/quotaExceeded|dailyLimitExceeded/i.test(reason)) return "quota";
  if (/keyInvalid|badRequest|apiKey/i.test(reason)) return "key";
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason)) return "disabled";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  return "http";
}

/** The full result, error included — used where the screen must explain a failure. */
async function ytResult<T>(path: string, params: Record<string, string>, revalidate: number): Promise<YtResult<T>> {
  if (!KEY) return { data: null, error: { code: "no_key" } };
  const known = quotaState();
  if (known.exhausted) return { data: null, error: { code: "quota", message: `quota resets at ${known.resetsAt}` } };
  const qs = new URLSearchParams({ key: KEY, ...params });
  try {
    const res = await fetch(`${API}/${path}?${qs.toString()}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      next: { revalidate, tags: ["youtube"] },
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as
        | { error?: { message?: string; errors?: { reason?: string }[] } }
        | null;
      const reason = body?.error?.errors?.[0]?.reason ?? "";
      const code = errorCode(res.status, reason);
      if (code === "quota") markQuotaExhausted();
      return { data: null, error: { code, status: res.status, reason, message: body?.error?.message } };
    }
    return { data: (await res.json()) as T, error: null };
  } catch (e) {
    return { data: null, error: { code: "network", message: e instanceof Error ? e.message : String(e) } };
  }
}

async function yt<T>(path: string, params: Record<string, string>, revalidate: number): Promise<T | null> {
  return (await ytResult<T>(path, params, revalidate)).data;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapVideo(item: any): YtVideo {
  const sn = item.snippet ?? {};
  const st = item.statistics ?? {};
  const cd = item.contentDetails ?? {};
  return {
    id: typeof item.id === "string" ? item.id : (item.id?.videoId ?? ""),
    title: sn.title ?? "",
    channelId: sn.channelId ?? "",
    channelTitle: sn.channelTitle ?? "",
    publishedAt: sn.publishedAt ?? "",
    views: Number(st.viewCount ?? 0),
    likes: st.likeCount !== undefined ? Number(st.likeCount) : null,
    comments: st.commentCount !== undefined ? Number(st.commentCount) : null,
    durationSec: parseDuration(cd.duration ?? ""),
    thumbnail:
      sn.thumbnails?.medium?.url ?? sn.thumbnails?.default?.url ?? "",
    description: sn.description,
    tags: Array.isArray(sn.tags) ? sn.tags : undefined,
    topics: Array.isArray(item.topicDetails?.topicCategories)
      ? item.topicDetails.topicCategories
          .map((url: string) => decodeURIComponent(String(url).split("/").pop() ?? "").replace(/_/g, " "))
          .filter(Boolean)
      : undefined,
  };
}

function mapChannel(item: any): YtChannel {
  const sn = item.snippet ?? {};
  const st = item.statistics ?? {};
  return {
    id: item.id ?? "",
    title: sn.title ?? "",
    handle: sn.customUrl ?? "",
    subscribers: Number(st.subscriberCount ?? 0),
    views: Number(st.viewCount ?? 0),
    videoCount: Number(st.videoCount ?? 0),
    publishedAt: sn.publishedAt ?? "",
    thumbnail: sn.thumbnails?.default?.url ?? "",
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function parseDuration(iso: string): number {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/**
 * The owner's channel: env override, else his stored detection, else his live
 * Google session, else the env @handle. Detection is cached, so it costs quota once.
 */
export async function getOwnChannel(): Promise<OwnChannel | null> {
  if (USE_MOCK) {
    return {
      id: mock.CHANNEL_ID,
      title: mock.ownChannel.title,
      handle: mock.ownChannel.handle,
      thumbnail: mock.ownChannel.thumbnail,
      source: "session",
      at: 0,
    };
  }
  return resolveOwnChannel();
}

/** Resolve the owner's channel id, or null when it is not known yet. */
export async function resolveChannelId(): Promise<string | null> {
  const own = await getOwnChannel();
  return own?.id ?? null;
}

/** Full statistics for a set of video ids (snippet + statistics + contentDetails). */
export async function getVideos(ids: string[], revalidate = 3600): Promise<YtVideo[]> {
  if (USE_MOCK) return mock.videos.filter((v) => ids.includes(v.id));
  if (ids.length === 0) return [];
  const data = await yt<{ items?: unknown[] }>(
    "videos",
    { part: "snippet,statistics,contentDetails,topicDetails", id: ids.slice(0, 50).join(","), maxResults: "50" },
    revalidate,
  );
  return (data?.items ?? []).map(mapVideo);
}

/**
 * The same lookup for more than 50 ids: videos.list takes 50 at a time, so a channel-wide
 * read asks in pages instead of quietly keeping only the first 50.
 */
async function getVideosBatched(ids: string[], revalidate: number): Promise<YtVideo[]> {
  if (USE_MOCK) return mock.videos.filter((v) => ids.includes(v.id));
  const out: YtVideo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    out.push(...(await getVideos(ids.slice(i, i + 50), revalidate)));
  }
  return out;
}

/** Keyword search: search.list then videos.list statistics for the hits. */
export async function searchVideos(
  q: string,
  opts: { days?: number; order?: "relevance" | "viewCount" | "date"; max?: number; revalidate?: number } = {},
): Promise<YtVideo[]> {
  const { days = 180, order = "relevance", max = 25, revalidate = 21600 } = opts;
  if (USE_MOCK) return mock.search(q);
  const publishedAfter = new Date(Date.now() - days * 86400_000).toISOString();
  const data = await yt<{ items?: Array<{ id?: { videoId?: string } }> }>(
    "search",
    {
      part: "snippet",
      type: "video",
      q,
      order,
      maxResults: String(max),
      publishedAfter,
      relevanceLanguage: "ar",
      safeSearch: "none",
    },
    revalidate,
  );
  const ids = (data?.items ?? [])
    .map((it) => it.id?.videoId)
    .filter((id): id is string => Boolean(id));
  return getVideos(ids, revalidate);
}

/**
 * search.list with the failure preserved. This is the expensive call (100 quota
 * units each), so callers show the reason instead of pretending there were no results.
 */
export async function searchVideosDetailed(
  q: string,
  opts: {
    days?: number;
    order?: "relevance" | "viewCount" | "date";
    max?: number;
    revalidate?: number;
    /** ISO country code the answer is ranked for. Without it the pool is whatever the
     *  server's own IP ranks, which on a datacenter is not what the viewer sees. */
    region?: string;
  } = {},
): Promise<{ videos: YtVideo[]; error: YtError | null }> {
  const { days = 180, order = "relevance", max = 25, revalidate = 21600, region } = opts;
  if (USE_MOCK) {
    if (mock.FORCED_QUOTA) {
      markQuotaExhausted();
      return { videos: [], error: mockQuotaError() };
    }
    if (mock.FORCED_ERROR) return { videos: [], error: mockHttpError() };
    if (mock.FORCED_EMPTY) return { videos: [], error: null };
    return { videos: mock.search(q), error: null };
  }
  const publishedAfter = new Date(Date.now() - days * 86400_000).toISOString();
  const result = await ytResult<{ items?: Array<{ id?: { videoId?: string } }> }>(
    "search",
    {
      part: "snippet",
      type: "video",
      q,
      order,
      maxResults: String(max),
      publishedAfter,
      relevanceLanguage: "ar",
      ...(region ? { regionCode: region } : {}),
      safeSearch: "none",
    },
    revalidate,
  );
  if (result.error) return { videos: [], error: result.error };
  const ids = (result.data?.items ?? [])
    .map((it) => it.id?.videoId)
    .filter((id): id is string => Boolean(id));
  return { videos: await getVideos(ids, revalidate), error: null };
}

/** Statistics for a set of channel ids. */
export async function getChannels(ids: string[], revalidate = 3600): Promise<YtChannel[]> {
  if (USE_MOCK) return mock.channels.filter((c) => ids.includes(c.id));
  if (ids.length === 0) return [];
  const data = await yt<{ items?: unknown[] }>(
    "channels",
    { part: "snippet,statistics", id: ids.slice(0, 50).join(","), maxResults: "50" },
    revalidate,
  );
  return (data?.items ?? []).map(mapChannel);
}

/** The owner channel's recent uploads (newest first). */
export async function getOwnUploads(max = 40, revalidate = 21600): Promise<YtVideo[]> {
  if (USE_MOCK) return mock.ownUploads.slice(0, max);
  const channelId = await resolveChannelId();
  if (!channelId) return [];
  const data = await yt<{ items?: Array<{ id?: { videoId?: string } }> }>(
    "search",
    { part: "snippet", channelId, type: "video", order: "date", maxResults: String(max) },
    revalidate,
  );
  const ids = (data?.items ?? [])
    .map((it) => it.id?.videoId)
    .filter((id): id is string => Boolean(id));
  return getVideos(ids, revalidate);
}

/**
 * The uploads playlist of a channel. One cheap channels.list call (1 unit) and it
 * gives every upload without search.list, which is capped at ~100 calls a day.
 */
export async function getUploadsPlaylistId(channelId: string, revalidate = 21600): Promise<string | null> {
  if (!channelId) return null;
  if (USE_MOCK) return mock.uploadsPlaylistId(channelId);
  const data = await yt<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(
    "channels",
    { part: "contentDetails", id: channelId },
    revalidate,
  );
  return data?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads ?? null;
}

/**
 * Newest videos of an uploads playlist: 1 unit per 50 playlist items plus
 * 1 unit per videos.list page (50 ids), so 100 videos cost 4 units in total.
 */
export async function getPlaylistVideos(playlistId: string, max = 50, revalidate = 21600): Promise<YtVideo[]> {
  if (USE_MOCK) return mock.playlistVideos(playlistId).slice(0, max);
  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 10 && ids.length < max; page++) {
    const take = Math.min(50, max - ids.length);
    const data = await yt<{ items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string }>(
      "playlistItems",
      { part: "contentDetails", playlistId, maxResults: String(take), ...(pageToken ? { pageToken } : {}) },
      revalidate,
    );
    for (const item of data?.items ?? []) {
      const id = item.contentDetails?.videoId;
      if (id) ids.push(id);
    }
    pageToken = data?.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return getVideosBatched(ids.slice(0, max), revalidate);
}

/** Every upload of a channel we can see, newest first — the outlier finder's input. */
export async function getChannelUploads(channelId: string, max = 50, revalidate = 21600): Promise<YtVideo[]> {
  return (await getChannelUploadsDetailed(channelId, max, revalidate)).videos;
}

/**
 * The same read with the failure kept, for the screens that must say "YouTube could not
 * answer" instead of "this channel has no videos". A page that shows an empty channel
 * because a call failed is worse than a page that says nothing is known yet.
 */
export async function getChannelUploadsDetailed(
  channelId: string,
  max = 50,
  revalidate = 21600,
): Promise<{ videos: YtVideo[]; error: YtError | null }> {
  if (!channelId) return { videos: [], error: { code: "not_found" } };
  if (USE_MOCK) {
    if (mock.FORCED_QUOTA) {
      markQuotaExhausted();
      return { videos: [], error: mockQuotaError() };
    }
    if (mock.FORCED_ERROR) return { videos: [], error: mockHttpError() };
    if (mock.FORCED_EMPTY) return { videos: [], error: null };
    return { videos: mock.channelUploads(channelId).slice(0, max), error: null };
  }
  const playlist = await ytResult<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(
    "channels",
    { part: "contentDetails", id: channelId },
    revalidate,
  );
  if (playlist.error) return { videos: [], error: playlist.error };
  const playlistId = playlist.data?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads ?? null;
  if (!playlistId) return { videos: [], error: { code: "not_found" } };

  const ids: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 10 && ids.length < max; page++) {
    const take = Math.min(50, max - ids.length);
    const items = await ytResult<{ items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string }>(
      "playlistItems",
      { part: "contentDetails", playlistId, maxResults: String(take), ...(pageToken ? { pageToken } : {}) },
      revalidate,
    );
    if (items.error) return { videos: [], error: items.error };
    for (const item of items.data?.items ?? []) {
      const id = item.contentDetails?.videoId;
      if (id) ids.push(id);
    }
    pageToken = items.data?.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return { videos: await getVideosBatched(ids.slice(0, max), revalidate), error: null };
}

/** Live-ish stats for the owner channel. `fresh` skips the cache (polled route). */
export async function getChannelStats(fresh = false): Promise<YtChannel | null> {
  if (USE_MOCK) return { ...mock.ownChannel };
  const channelId = await resolveChannelId();
  if (!channelId) return null;
  if (fresh && KEY) {
    try {
      const qs = new URLSearchParams({ key: KEY, part: "snippet,statistics", id: channelId });
      const res = await fetch(`${API}/channels?${qs.toString()}`, {
        headers: { "user-agent": UA },
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { items?: unknown[] };
      const item = data.items?.[0];
      return item ? mapChannel(item) : null;
    } catch {
      return null;
    }
  }
  const list = await getChannels([channelId], 300);
  return list[0] ?? null;
}

/** Niche seed queries for the Arabic film-recap space. */
export const NICHE_SEEDS = ["ملخص فيلم", "شرح نهاية فيلم", "ملخص فيلم رعب", "قصة فيلم"];

/**
 * Recent (14d) high-view videos per seed query — the base for the home page's topics
 * and for alerts. The failure is kept, not swallowed: the home page has to say when
 * YouTube could not answer instead of showing yesterday's list.
 */
export async function getTrendingNicheDetailed(
  revalidate = 21600,
): Promise<{ bundles: TrendingBundle[]; error: YtError | null }> {
  if (USE_MOCK) {
    if (mock.FORCED_QUOTA) {
      markQuotaExhausted();
      return { bundles: [], error: mockQuotaError() };
    }
    if (mock.FORCED_ERROR) return { bundles: [], error: mockHttpError() };
    if (mock.FORCED_EMPTY) return { bundles: [], error: null };
    return { bundles: mock.trending, error: null };
  }
  const bundles: TrendingBundle[] = [];
  let error: YtError | null = null;
  for (const query of NICHE_SEEDS) {
    const result = await searchVideosDetailed(query, { days: 14, order: "viewCount", max: 8, revalidate });
    if (result.error && !error) error = result.error;
    bundles.push({ query, videos: result.videos });
  }
  return { bundles, error };
}

/** The same search without the failure, for pages that only need the list. */
export async function getTrendingNiche(revalidate = 21600): Promise<TrendingBundle[]> {
  return (await getTrendingNicheDetailed(revalidate)).bundles;
}
