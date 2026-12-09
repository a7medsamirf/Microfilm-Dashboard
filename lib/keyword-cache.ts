/**
 * Cache for keyword searches, in three layers:
 *   1. memory — one server instance, instant;
 *   2. KV — a shared Redis store (Vercel KV or Upstash), survives new instances
 *      and redeploys, so the same keyword is never paid for twice in a day;
 *   3. YouTube — only when both miss. search.list costs 100 of the 10,000 daily units.
 *
 * KV is optional. Without KV_REST_API_URL / UPSTASH_REDIS_REST_URL the cache still
 * works, it just does not survive a cold start. The screen says which one it used.
 */
import { createHash } from "node:crypto";
import { normArabic, type KeywordAnalysis } from "./vidiq";

/** How long a keyword answer stays cached. At least one day, as asked. */
export const CACHE_HOURS = (() => {
  const raw = Number(process.env.KEYWORD_CACHE_HOURS || 24);
  return Number.isFinite(raw) && raw >= 24 ? raw : 24;
})();
export const CACHE_TTL_SECONDS = Math.round(CACHE_HOURS * 3600);

/** How many real searches one day may spend, so a burst cannot burn the whole quota. */
export const DAILY_SEARCH_LIMIT = (() => {
  const raw = Number(process.env.KEYWORD_DAILY_LIMIT || 80);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 80;
})();

/**
 * Bumped whenever the analysis payload gains a field: an answer cached before the change
 * has no value for it, so it is treated as a miss instead of rendering half-empty.
 */
export const ANALYSIS_VERSION = 2;

export interface KeywordPayload {
  v?: number;
  query: string;
  analysis: KeywordAnalysis;
  /** When the answer was produced by YouTube (ISO). */
  savedAt: string;
}

export type CacheSource = "memory" | "kv" | "youtube";

interface Stored {
  at: number;
  payload: KeywordPayload;
}

const memory = new Map<string, Stored>();

/** Same words, same key: case, spacing, Arabic diacritics and letter shapes do not matter. */
export function normalizeQuery(query: string): string {
  return normArabic(query).replace(/\s+/g, " ").trim();
}

export function cacheKey(query: string): string {
  const hash = createHash("sha1").update(normalizeQuery(query)).digest("hex").slice(0, 24);
  return `kw:v2:${hash}`;
}

/* ------------------------------------------------------------------ KV (Redis REST) */

interface KvConfig {
  url: string;
  token: string;
  provider: "vercel-kv" | "upstash";
}

export function kvConfig(): KvConfig | null {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return {
    url: url.replace(/\/+$/, ""),
    token,
    provider: process.env.KV_REST_API_URL ? "vercel-kv" : "upstash",
  };
}

/** One Redis command over the REST API. Returns null when KV is off or unreachable. */
export async function kvCommand<T = unknown>(command: Array<string | number>): Promise<T | null> {
  const config = kvConfig();
  if (!config) return null;
  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as { result?: T } | null;
    return (json?.result ?? null) as T | null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ public API */

export function cacheStatus(): { kv: boolean; provider: string | null; ttlHours: number; dailyLimit: number } {
  const config = kvConfig();
  return { kv: Boolean(config), provider: config?.provider ?? null, ttlHours: CACHE_HOURS, dailyLimit: DAILY_SEARCH_LIMIT };
}

export async function readCache(query: string): Promise<{ payload: KeywordPayload; source: CacheSource } | null> {
  const key = cacheKey(query);
  const local = memory.get(key);
  if (local && Date.now() - local.at < CACHE_TTL_SECONDS * 1000) {
    return { payload: local.payload, source: "memory" };
  }
  if (local) memory.delete(key);

  const raw = await kvCommand<string>(["GET", key]);
  if (!raw) return null;
  try {
    const payload = JSON.parse(raw) as KeywordPayload;
    if (!payload?.analysis || payload.v !== ANALYSIS_VERSION) return null;
    memory.set(key, { at: Date.now(), payload });
    return { payload, source: "kv" };
  } catch {
    return null;
  }
}

export async function writeCache(query: string, payload: KeywordPayload): Promise<{ stored: "memory" | "kv" }> {
  const key = cacheKey(query);
  memory.set(key, { at: Date.now(), payload });
  const ok = await kvCommand<string>(["SET", key, JSON.stringify(payload), "EX", CACHE_TTL_SECONDS]);
  return { stored: ok === "OK" ? "kv" : "memory" };
}

/**
 * Counts real searches for today in KV and says whether this one is still allowed.
 * Returns null when KV is off, because a per-instance counter would be misleading.
 */
export async function countSearch(): Promise<{ today: number; limit: number; blocked: boolean } | null> {
  if (!kvConfig()) return null;
  const day = new Date().toISOString().slice(0, 10);
  const key = `kw:count:${day}`;
  const count = await kvCommand<number>(["INCR", key]);
  if (count === null) return null;
  if (count === 1) await kvCommand(["EXPIRE", key, 60 * 60 * 48]);
  return { today: count, limit: DAILY_SEARCH_LIMIT, blocked: count > DAILY_SEARCH_LIMIT };
}

/** Test hook: forget the per-instance layer. */
export function clearMemoryCache(): void {
  memory.clear();
}
