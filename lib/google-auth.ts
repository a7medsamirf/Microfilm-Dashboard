import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import {
  emailFromIdToken,
  emailFromUserInfo,
  isOwnerEmail,
  maskEmail,
  normalizeEmail,
  ownerEmails,
  type TokenIdentity,
} from "@/lib/owner";

/**
 * Single-owner Google OAuth for the YouTube Analytics + Reporting APIs.
 *
 * - Read-only scopes only (no write, no monetary scope).
 * - Only GOOGLE_OWNER_EMAIL can sign in. Everyone else is rejected in the callback.
 * - The session lives in an encrypted (AES-256-GCM), httpOnly cookie. The refresh token is
 *   stored inside it, or taken from the GOOGLE_REFRESH_TOKEN env var if you set one.
 * - Data is only ever fetched on the server when a valid owner session exists.
 */

export const SCOPES = [
  // openid + email are what make Google put the account's address in the id_token.
  // Without them the token response carries no identity at all.
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export const SESSION_COOKIE = "mf_studio";
export const STATE_COOKIE = "mf_oauth_state";
/** Short-lived note explaining a rejected sign-in, so the page can show both addresses. */
export const AUTH_INFO_COOKIE = "mf_auth_info";
const SESSION_DAYS = 30;
const AUTH_INFO_MINUTES = 10;

const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

export interface GoogleConfigState {
  hasClient: boolean;
  hasOwner: boolean;
  ready: boolean;
}

export function googleConfig(): GoogleConfigState {
  const hasClient = !!(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
  const hasOwner = ownerEmails().length > 0;
  // With a shared store and no named owner, the first successful sign-in claims the
  // deployment (see lib/owner-claim.ts), so the flow is still usable.
  return { hasClient, hasOwner, ready: hasClient && hasOwner };
}

export function studioMock(): boolean {
  return process.env.YOUTUBE_MOCK === "1";
}

function secretKey(): Buffer {
  const secret = process.env.SESSION_SECRET?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  return createHash("sha256").update(`microfilm-studio:${secret}`).digest();
}

export function seal(payload: object): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64url");
}

export function unseal<T>(value: string | undefined): T | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", secretKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const dec = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(dec.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function redirectUri(origin: string): string {
  return process.env.GOOGLE_REDIRECT_URI?.trim() || `${origin}/api/google/callback`;
}

/** Public origin of this request, behind Vercel's proxy too. */
export function originOf(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export function authUrl(origin: string, state: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // select_account makes Google show the account picker instead of silently reusing
    // whichever Google session the browser already has (a common cause of "wrong account").
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenCall(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      ...body,
    }),
    cache: "no-store",
  });
  return (await res.json()) as TokenResponse;
}

export function exchangeCode(code: string, origin: string) {
  return tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });
}

export async function refreshAccessToken(refreshToken: string): Promise<string> {
  const r = await tokenCall({ grant_type: "refresh_token", refresh_token: refreshToken });
  if (!r.access_token) {
    throw new Error(r.error === "invalid_grant" ? "invalid_grant" : r.error_description || r.error || "token_error");
  }
  return r.access_token;
}

/** Ask Google who the access token belongs to. Used when the id_token carries no address. */
export async function identityFromUserInfo(accessToken: string): Promise<TokenIdentity | null> {
  try {
    const res = await fetch(USERINFO_URL, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return emailFromUserInfo(await res.json());
  } catch {
    return null;
  }
}

/**
 * The account that just signed in.
 *
 * Primary source is the id_token (Google always returns one because we ask for openid).
 * If it is missing, or has no email claim, ask the userinfo endpoint with the access
 * token. Both paths come from Google over TLS, so the address is trustworthy either way;
 * `email_verified: false` is still honoured as a rejection.
 */
export async function resolveIdentity(tokens: TokenResponse): Promise<TokenIdentity | null> {
  const fromToken = emailFromIdToken(tokens.id_token);
  if (fromToken?.email) return fromToken;
  if (tokens.access_token) return identityFromUserInfo(tokens.access_token);
  return null;
}

export function isOwner(email: string | null | undefined): boolean {
  return isOwnerEmail(email);
}

export interface Session {
  email: string;
  rt?: string;
  exp: number;
  /**
   * Set only by the callback after a Brand Account sign-in was verified against the
   * owner channel. The cookie is sealed (AES-256-GCM), so this cannot be forged.
   */
  brand?: boolean;
}

export function newSessionValue(email: string, rt?: string, brand = false): string {
  return seal({
    email: normalizeEmail(email),
    rt,
    exp: Date.now() + SESSION_DAYS * 86400_000,
    ...(brand ? { brand: true } : {}),
  } satisfies Session);
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 86400,
};

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const s = unseal<Session>(jar.get(SESSION_COOKIE)?.value);
  if (!s || s.exp < Date.now()) return null;
  // A verified Brand Account session is as good as an env-listed address.
  if (!isOwner(s.email) && !s.brand) return null;
  return s;
}

/** Refresh token to use: env var wins (survives cookie clearing), else the one in the session. */
export function refreshTokenFor(session: Session): string | null {
  return process.env.GOOGLE_REFRESH_TOKEN?.trim() || session.rt || null;
}

// ---------- rejected sign-in note ----------

export interface AuthInfo {
  /** Which check failed: "owner" | "noverified" | "noemail". */
  reason: string;
  /** The address Google returned (full: it is the visitor's own account). */
  got?: string;
  /** The configured owners, already masked. */
  want: string[];
  /** Where the address came from: id_token or userinfo. */
  source?: string;
  /** The channel this sign-in could read, when a Brand Account was refused. */
  channelId?: string;
  at: number;
}

export function newAuthInfoValue(info: Omit<AuthInfo, "at">): string {
  return seal({ ...info, at: Date.now() } satisfies AuthInfo);
}

export const authInfoCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: AUTH_INFO_MINUTES * 60,
};

/** Read (and validate) the note left by the callback. Expired or foreign notes are ignored. */
export async function getAuthInfo(): Promise<AuthInfo | null> {
  const jar = await cookies();
  const info = unseal<AuthInfo>(jar.get(AUTH_INFO_COOKIE)?.value);
  if (!info || !info.at || Date.now() - info.at > AUTH_INFO_MINUTES * 60_000) return null;
  return info;
}

/** Owner addresses as they can be shown in an error message or a debug response. */
export function maskedOwners(): string[] {
  // Two spellings of the same mailbox (gmail.com / googlemail.com, dots) mask the same,
  // and repeating one entry in the message just looks like a bug.
  return [...new Set(ownerEmails().map(maskEmail))];
}

export { maskEmail };
