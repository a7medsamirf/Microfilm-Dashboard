/**
 * Owner-email matching, kept dependency-free so it can be unit-tested on its own.
 *
 * Real-world env vars arrive with surprises: a trailing newline pasted from a text
 * file, a pair of quotes kept from a .env line, a zero-width space from a web UI, a
 * Gmail address typed with different dots than the account really has. Every one of
 * those used to look exactly like "wrong account" to the callback. This module
 * normalizes both sides before comparing and can say, for the error message, what
 * Google returned next to what was configured.
 */

const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;

/** Trim, drop invisible characters, strip wrapping quotes and a mailto: prefix, lowercase. */
export function normalizeEmail(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = String(raw).replace(INVISIBLE, "").trim();
  // Quotes can end up inside the value too ("a@b.com" pasted from .env, or “a@b.com”)
  s = s.replace(/^[\s"'`“”‘’«»<>()]+/, "").replace(/[\s"'`“”‘’«»<>()]+$/, "");
  s = s.replace(/^mailto:/i, "");
  s = s.replace(/[\s,;]+$/, "").trim().toLowerCase();
  // A trailing dot is legal in DNS but never part of a Google account address.
  s = s.replace(/\.+$/, "");
  return s;
}

/** Split GOOGLE_OWNER_EMAIL into entries: comma, semicolon, whitespace or newline separated. */
export function parseOwnerList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const out = String(raw)
    .split(/[\s,;]+/)
    .map(normalizeEmail)
    .filter((s) => s.includes("@"));
  return [...new Set(out)];
}

/**
 * Google page identities (`something@gpages.plusgoogle.com`, the address YouTube shows
 * for an old Google+ page) look like emails but can never sign in, so they are kept out
 * of the allowed list instead of silently breaking the callback.
 */
export function isPageIdentity(email: string | null | undefined): boolean {
  const e = normalizeEmail(email);
  return /@(?:[a-z0-9-]+\.)?plusgoogle\.com$/.test(e);
}

/** Entries in GOOGLE_OWNER_EMAIL that can never be used to sign in. */
export function pageIdentityOwners(): string[] {
  return parseOwnerList(process.env.GOOGLE_OWNER_EMAIL).filter(isPageIdentity);
}

/**
 * The configured owners, read from the environment each call (Vercel can swap envs per
 * request). Brand Account addresses are kept: listing one is an explicit allow for that
 * identity, and the callback still checks the channel it can read.
 */
export function ownerEmails(): string[] {
  return parseOwnerList(process.env.GOOGLE_OWNER_EMAIL);
}

/**
 * Gmail treats dots in the local part as decoration and googlemail.com as gmail.com,
 * so both spellings are the same mailbox. Used only as a second chance after an exact
 * match fails; non-Gmail domains are compared exactly.
 */
function mailboxKey(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (domain !== "gmail.com" && domain !== "googlemail.com") return null;
  return `${local.replace(/\./g, "")}@gmail.com`;
}

export function isOwnerEmail(email: string | null | undefined, owners: string[] = ownerEmails()): boolean {
  const e = normalizeEmail(email);
  if (!e || !e.includes("@")) return false;
  const list = owners.map(normalizeEmail).filter((o) => o.includes("@"));
  if (list.includes(e)) return true;
  const key = mailboxKey(e);
  return key !== null && list.some((o) => mailboxKey(o) === key);
}

/**
 * `ahmed.samir.farid@gmail.com` -> `ahm***@gmail.com`.
 * Enough to spot a typo or a different account without printing the full address.
 */
export function maskEmail(raw: string | null | undefined): string {
  const e = normalizeEmail(raw);
  if (!e) return "(none)";
  const at = e.lastIndexOf("@");
  if (at < 1) return `${e.slice(0, 3)}***`;
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);
  const head = local.slice(0, 3);
  return `${head}${local.length > 3 ? "***" : "***"}@${domain}`;
}

export interface TokenIdentity {
  email: string;
  /** false only when Google explicitly says the address is unverified. */
  verified: boolean;
  source: "id_token" | "userinfo";
  name?: string;
}

interface IdTokenClaims {
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  sub?: unknown;
}

/**
 * Reads the claims of an id_token.
 *
 * The id_token comes straight from Google's token endpoint over TLS (it is never
 * accepted from the browser), so decoding the payload here is enough: there is no
 * third party that could have signed it. Signature checking would only re-verify a
 * channel that is already private.
 */
export function emailFromIdToken(idToken: string | undefined | null): TokenIdentity | null {
  if (!idToken) return null;
  const parts = idToken.split(".");
  if (parts.length < 2) return null;
  let claims: IdTokenClaims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as IdTokenClaims;
  } catch {
    return null;
  }
  const email = normalizeEmail(typeof claims.email === "string" ? claims.email : "");
  if (!email) return null;
  return {
    email,
    verified: claims.email_verified !== false && claims.email_verified !== "false",
    source: "id_token",
    name: typeof claims.name === "string" ? claims.name : undefined,
  };
}

/** Same shape, from the OpenID userinfo endpoint's JSON. */
export function emailFromUserInfo(payload: unknown): TokenIdentity | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as IdTokenClaims;
  const email = normalizeEmail(typeof p.email === "string" ? p.email : "");
  if (!email) return null;
  return {
    email,
    verified: p.email_verified !== false && p.email_verified !== "false",
    source: "userinfo",
    name: typeof p.name === "string" ? p.name : undefined,
  };
}
