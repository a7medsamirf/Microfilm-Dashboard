/**
 * The owner's own YouTube channel, without asking him to paste an id into Vercel.
 *
 * Order of resolution:
 *   1. YOUTUBE_CHANNEL_ID in env  — an explicit override, always wins.
 *   2. the shared/in-memory cache — what we detected last time (so public pages work
 *      without a session and without spending a single quota unit).
 *   3. his Google session         — channels.list?mine=true with his own access token,
 *      then the answer is cached for the next request.
 *   4. YOUTUBE_CHANNEL_HANDLE     — @handle resolved through the API key.
 *
 * Detection costs 1 quota unit, once per cache lifetime, and only when he is signed in.
 */
import { cookies } from "next/headers";
import { ACCOUNTS_COOKIE, activeChannel, unsealVault } from "@/lib/accounts";
import { channelIdFromHtml } from "@/lib/channel-html";
import { getSession, refreshTokenFor, refreshAccessToken } from "@/lib/google-auth";
import { kvCommand, kvConfig } from "@/lib/keyword-cache";

const CACHE_KEY = "own:channel:v1";
const TTL_SECONDS = 7 * 86400;
const API = "https://www.googleapis.com/youtube/v3";

export type ChannelSource = "active" | "env-id" | "session" | "cache" | "env-handle";

export interface OwnChannel {
  id: string;
  title: string;
  handle: string;
  thumbnail: string;
  /** Where this answer came from: the env var, his session, or the stored detection. */
  source: ChannelSource;
  /** When it was detected (ms). 0 for an env-provided id. */
  at: number;
}

interface Stored extends Omit<OwnChannel, "source"> {}

/** Per-process copy, so one request does not hit KV twice. */
let memory: { value: OwnChannel; at: number } | null = null;

const env = (name: string) => (process.env[name] || "").trim();

function mapChannel(item: unknown): OwnChannel | null {
  const row = item as
    | {
        id?: string;
        snippet?: { title?: string; customUrl?: string; thumbnails?: { default?: { url?: string } } };
      }
    | undefined;
  if (!row?.id) return null;
  return {
    id: row.id,
    title: row.snippet?.title ?? "",
    handle: row.snippet?.customUrl ?? "",
    thumbnail: row.snippet?.thumbnails?.default?.url ?? "",
    source: "session",
    at: Date.now(),
  };
}

/** The last detected channel, from memory or the shared store. Null when neither has one. */
export async function cachedOwnChannel(): Promise<OwnChannel | null> {
  if (memory && Date.now() - memory.at < TTL_SECONDS * 1000) return { ...memory.value, source: "cache" };
  if (!kvConfig()) return null;
  try {
    const raw = await kvCommand(["GET", CACHE_KEY]);
    if (typeof raw !== "string" || !raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    if (!parsed?.id) return null;
    memory = { value: { ...parsed, source: "cache" }, at: Date.now() };
    return { ...parsed, source: "cache" };
  } catch {
    return null;
  }
}

/** Remember a detected channel for public pages and later visits. */
export async function rememberOwnChannel(channel: OwnChannel): Promise<void> {
  memory = { value: channel, at: Date.now() };
  if (!kvConfig()) return;
  try {
    await kvCommand(["SET", CACHE_KEY, JSON.stringify({ ...channel, source: undefined }), "EX", String(TTL_SECONDS)]);
  } catch {
    /* the memory copy still serves this instance */
  }
}

/** channels.list?mine=true with the signed-in account's own token. */
export async function detectOwnChannel(accessToken: string): Promise<OwnChannel | null> {
  try {
    const qs = new URLSearchParams({ part: "id,snippet", mine: "true" });
    const res = await fetch(`${API}/channels?${qs.toString()}`, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: unknown[] };
    return mapChannel(data.items?.[0]);
  } catch {
    return null;
  }
}

/** An access token for the signed-in owner, or null when there is no session. */
export async function sessionAccessToken(): Promise<string | null> {
  try {
    const session = await getSession();
    if (!session) return null;
    const rt = refreshTokenFor(session);
    if (!rt) return null;
    return await refreshAccessToken(rt);
  } catch {
    return null;
  }
}

/** The channel picked in the header switcher, when the cookie still holds it. */
export async function selectedChannel(): Promise<OwnChannel | null> {
  try {
    const jar = await cookies();
    const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
    const channel = activeChannel(vault);
    if (!channel) return null;
    return {
      id: channel.id,
      title: channel.title,
      handle: channel.handle ?? "",
      thumbnail: channel.thumbnail ?? "",
      source: "active",
      at: 0,
    };
  } catch {
    return null;
  }
}

/** Resolve the owner channel in the documented order. */
export async function resolveOwnChannel(): Promise<OwnChannel | null> {
  // The switcher is an explicit choice by the owner, so it beats the env fallback.
  const selected = await selectedChannel();
  if (selected) return selected;

  const envId = env("YOUTUBE_CHANNEL_ID");
  if (envId) {
    return {
      id: envId,
      title: "",
      handle: env("YOUTUBE_CHANNEL_HANDLE"),
      thumbnail: "",
      source: "env-id",
      at: 0,
    };
  }

  const cached = await cachedOwnChannel();
  if (cached) return cached;

  const token = await sessionAccessToken();
  if (token) {
    const detected = await detectOwnChannel(token);
    if (detected) {
      await rememberOwnChannel(detected);
      return detected;
    }
  }

  const handle = env("YOUTUBE_CHANNEL_HANDLE");
  const key = env("YOUTUBE_API_KEY");

  // The public channel page first: it costs no quota, so it still works when the daily
  // quota is gone (which is exactly when a sign-in must not fail).
  if (handle) {
    const scraped = await handleChannelId(handle);
    if (scraped) {
      const value: OwnChannel = {
        id: scraped,
        title: "",
        handle,
        thumbnail: "",
        source: "env-handle",
        at: Date.now(),
      };
      await rememberOwnChannel(value);
      return value;
    }
  }

  // Then the Data API, which also brings the channel's title.
  if (handle && key) {
    try {
      const qs = new URLSearchParams({ key, part: "id,snippet", forHandle: handle.replace(/^@/, "") });
      const res = await fetch(`${API}/channels?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { items?: unknown[] };
        const found = mapChannel(data.items?.[0]);
        if (found) {
          const value = { ...found, handle, source: "env-handle" as const };
          await rememberOwnChannel(value);
          return value;
        }
      }
    } catch {
      /* the page attempt above is the fallback */
    }
  }
  return null;
}

/**
 * Turn @handle into UC... without the Data API: YouTube's public channel page carries the
 * id in its metadata. Costs no quota, so it still works when the daily quota is gone.
 */
export async function handleChannelId(handle: string): Promise<string | null> {
  const clean = handle.replace(/^@/, "").trim();
  if (!clean) return null;
  for (const url of [`https://www.youtube.com/@${clean}`, `https://www.youtube.com/c/${clean}`]) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; microfilm-dashboard/1.0)" },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const id = channelIdFromHtml(await res.text());
      if (id) return id;
    } catch {
      /* try the next shape */
    }
  }
  return null;
}
