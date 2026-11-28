import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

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
  "openid",
  "email",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export const SESSION_COOKIE = "mf_studio";
export const STATE_COOKIE = "mf_oauth_state";
const SESSION_DAYS = 30;

export interface GoogleConfigState {
  hasClient: boolean;
  hasOwner: boolean;
  ready: boolean;
}

export function googleConfig(): GoogleConfigState {
  const hasClient = !!(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
  const hasOwner = !!process.env.GOOGLE_OWNER_EMAIL?.trim();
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
    prompt: "consent",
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

/** The id_token comes straight from Google's token endpoint over TLS, so reading its claims is enough here. */
export function emailFromIdToken(idToken: string | undefined): { email: string; verified: boolean } | null {
  try {
    if (!idToken) return null;
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return { email: String(payload.email || "").toLowerCase(), verified: payload.email_verified === true };
  } catch {
    return null;
  }
}

export function isOwner(email: string): boolean {
  const owners = (process.env.GOOGLE_OWNER_EMAIL || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return owners.includes(email.toLowerCase());
}

export interface Session {
  email: string;
  rt?: string;
  exp: number;
}

export function newSessionValue(email: string, rt?: string): string {
  return seal({ email, rt, exp: Date.now() + SESSION_DAYS * 86400_000 } satisfies Session);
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
  if (!s || s.exp < Date.now() || !isOwner(s.email)) return null;
  return s;
}

/** Refresh token to use: env var wins (survives cookie clearing), else the one in the session. */
export function refreshTokenFor(session: Session): string | null {
  return process.env.GOOGLE_REFRESH_TOKEN?.trim() || session.rt || null;
}
