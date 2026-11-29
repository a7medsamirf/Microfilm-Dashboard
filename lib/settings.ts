/**
 * Server-side status for the /settings page.
 *
 * Everything here is a boolean, a masked address, a public id or a URL. Secrets
 * (client secret, refresh token, API key) never leave the server: the page only
 * learns whether they are present.
 */
import { cookies, headers } from "next/headers";
import { ACCOUNTS_COOKIE, MAX_ACCOUNTS, activeChannel, unsealVault } from "@/lib/accounts";
import { cacheStatus } from "./keyword-cache";
import { getSession, googleConfig, maskEmail, maskedOwners, redirectUri, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { getOwnChannel } from "@/lib/youtube";

const env = (name: string) => (process.env[name] || "").trim();

export interface SettingsState {
  origin: string;
  mock: boolean;
  youtube: {
    keyPresent: boolean;
    mock: boolean;
    channelId: string | null;
    channelHandle: string | null;
    /** The channel's display name, when we know it (detected or resolved). */
    channelTitle: string | null;
    /** "env-id" | "session" | "cache" | "env-handle" — how the channel was found. */
    channelSource: string | null;
    competitorCount: number;
    ready: boolean;
  };
  google: {
    clientIdPresent: boolean;
    clientSecretPresent: boolean;
    clientIdHint: string | null;
    ownerPresent: boolean;
    ownersMasked: string[];
    sessionEmail: string | null;
    hasRefreshToken: boolean;
    redirectUri: string;
    callbackUrl: string;
    redirectUriFromEnv: boolean;
    ready: boolean;
  };
  sheet: { pubIdPresent: boolean };
  /** Every Google account added in this browser, with the channels it can read. */
  accounts: {
    list: Array<{ email: string; name: string | null; brand: boolean; channels: Array<{ id: string; title: string }> }>;
    activeChannelId: string | null;
    max: number;
  };
  /** Keyword cache: whether a shared store is wired, and for how long answers live. */
  cache: { kv: boolean; provider: string | null; ttlHours: number; dailyLimit: number };
  /** Env var names still missing, in the order they should be added. */
  missingRequired: string[];
  missingOptional: string[];
}

export const ENV_VARS: { name: string; required: boolean; note: string }[] = [
  { name: "GOOGLE_CLIENT_ID", required: true, note: "OAuth client id (Web application)" },
  { name: "GOOGLE_CLIENT_SECRET", required: true, note: "OAuth client secret" },
  { name: "GOOGLE_OWNER_EMAIL", required: true, note: "the only Google account allowed in" },
  { name: "SESSION_SECRET", required: false, note: "random text that encrypts the session cookie" },
  { name: "GOOGLE_REDIRECT_URI", required: false, note: "only if the auto-detected callback is wrong" },
  { name: "YOUTUBE_API_KEY", required: false, note: "YouTube Data API v3 key" },
  { name: "YOUTUBE_CHANNEL_ID", required: false, note: "optional override: UC... id (auto-detected after sign-in)" },
  { name: "YOUTUBE_CHANNEL_HANDLE", required: false, note: "optional fallback: @handle" },
];

/** Only names, never values: this is what the copy button puts on the clipboard. */
export function envVarList(): string {
  return ENV_VARS.map((v) => `${v.name}=`).join("\n");
}

function clientIdHint(id: string): string | null {
  if (!id) return null;
  const project = /^(\d+)-/.exec(id)?.[1];
  if (project) return `${project.slice(0, 4)}…apps.googleusercontent.com`;
  return `${id.slice(0, 4)}…`;
}

export async function getSettingsState(): Promise<SettingsState> {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const origin = host ? `${proto}://${host}` : "";

  const cfg = googleConfig();
  const session = await getSession().catch(() => null);
  const jar = await cookies();
  const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
  const active = activeChannel(vault);

  const key = env("YOUTUBE_API_KEY");
  const own = await getOwnChannel().catch(() => null);
  const channelId = own?.id ?? null;
  const handle = own?.handle || env("YOUTUBE_CHANNEL_HANDLE") || null;
  const competitors = env("YOUTUBE_COMPETITOR_IDS").split(",").map((s) => s.trim()).filter(Boolean);
  const mock = studioMock();

  const missingRequired = [
    !cfg.hasClient && "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
    !cfg.hasOwner && "GOOGLE_OWNER_EMAIL",
  ].filter(Boolean) as string[];

  const missingOptional = [
    !env("SESSION_SECRET") && "SESSION_SECRET",
    !key && "YOUTUBE_API_KEY",
    !channelId && !handle && "YOUTUBE_CHANNEL_ID / YOUTUBE_CHANNEL_HANDLE",
  ].filter(Boolean) as string[];

  return {
    origin,
    mock,
    youtube: {
      keyPresent: !!key,
      mock,
      channelId: channelId || null,
      channelHandle: handle || null,
      channelTitle: own?.title || null,
      channelSource: own?.source ?? null,
      competitorCount: competitors.length,
      ready: mock || !!key,
    },
    google: {
      clientIdPresent: !!env("GOOGLE_CLIENT_ID"),
      clientSecretPresent: !!env("GOOGLE_CLIENT_SECRET"),
      clientIdHint: clientIdHint(env("GOOGLE_CLIENT_ID")),
      ownerPresent: cfg.hasOwner,
      ownersMasked: maskedOwners(),
      sessionEmail: session?.email ?? null,
      hasRefreshToken: !!(session && refreshTokenFor(session)),
      redirectUri: origin ? redirectUri(origin) : "",
      callbackUrl: origin ? `${origin}/api/google/callback` : "",
      redirectUriFromEnv: !!env("GOOGLE_REDIRECT_URI"),
      ready: cfg.ready,
    },
    sheet: { pubIdPresent: !!env("SHEET_PUB_ID") },
    accounts: {
      list: vault.accounts.map((a) => ({
        email: a.email,
        name: a.name ?? null,
        brand: a.brand ?? false,
        channels: a.channels.map((c) => ({ id: c.id, title: c.title })),
      })),
      activeChannelId: active?.id ?? null,
      max: MAX_ACCOUNTS,
    },
    cache: cacheStatus(),
    missingRequired,
    missingOptional,
  };
}

export { maskEmail };
