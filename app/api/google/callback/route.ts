import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCOUNTS_COOKIE,
  sealVault,
  unsealVault,
  upsertAccount,
  vaultCookieOptions,
  type VaultAccount,
} from "@/lib/accounts";
import { detectOwnChannel } from "@/lib/own-channel";
import { brandOwnsChannel } from "@/lib/brand-owner";
import { isPageIdentity } from "@/lib/owner";
import {
  AUTH_INFO_COOKIE,
  authInfoCookieOptions,
  exchangeCode,
  googleConfig,
  isOwner,
  maskedOwners,
  newAuthInfoValue,
  newSessionValue,
  originOf,
  resolveIdentity,
  safeEqual,
  SESSION_COOKIE,
  sessionCookieOptions,
  STATE_COOKIE,
  unseal,
  type AuthInfo,
} from "@/lib/google-auth";

export async function GET(req: Request) {
  const origin = originOf(req);
  const back = (reason?: string, info?: Omit<AuthInfo, "at">) => {
    const res = NextResponse.redirect(`${origin}/studio${reason ? `?auth=${reason}` : ""}`);
    res.cookies.delete(STATE_COOKIE);
    // The note is only ever written by this handler; an old one must not outlive a new attempt.
    if (info) res.cookies.set(AUTH_INFO_COOKIE, newAuthInfoValue(info), authInfoCookieOptions);
    else res.cookies.delete(AUTH_INFO_COOKIE);
    return res;
  };
  if (!googleConfig().ready) return back("config");

  const url = new URL(req.url);
  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";
  const cookieHeader = req.headers.get("cookie") || "";
  const raw = cookieHeader
    .split(/;\s*/)
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1);
  const saved = unseal<{ state: string; exp: number }>(raw);
  if (!code || !saved || saved.exp < Date.now() || !safeEqual(saved.state, state)) return back("state");

  const tokens = await exchangeCode(code, origin);
  if (!tokens.access_token) {
    return back("token", {
      reason: "token",
      want: maskedOwners(),
      source: tokens.error || undefined,
    });
  }

  const who = await resolveIdentity(tokens);
  if (!who) {
    // Neither the id_token nor userinfo returned an address: show the configured side only.
    return back("owner", { reason: "noemail", want: maskedOwners() });
  }
  if (!who.verified) {
    return back("owner", { reason: "noverified", got: who.email, want: maskedOwners(), source: who.source });
  }
  // A Brand Account identity is never matched by email: it is accepted only when its own
  // token can read the owner channel (see lib/brand-owner.ts).
  let brand = false;
  if (!isOwner(who.email)) {
    if (!isPageIdentity(who.email) || !tokens.access_token) {
      return back("owner", { reason: "owner", got: who.email, want: maskedOwners(), source: who.source });
    }
    const check = await brandOwnsChannel(tokens.access_token);
    if (!check.ok) {
      return back("brand", {
        reason: "brand",
        got: who.email,
        want: maskedOwners(),
        source: check.expectedId ? "brand-account" : "brand-account-unknown-channel",
        channelId: check.channelId ?? undefined,
      });
    }
    brand = true;
  }

  // Remember this account (and the channel it can read) so the header can switch between
  // channels later. One channels.list call per sign-in, cached afterwards.
  const jar = await cookies();
  const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
  const previous = vault.accounts.find((a) => a.email === who.email);
  const channel = tokens.access_token ? await detectOwnChannel(tokens.access_token) : null;
  const entry: VaultAccount = {
    email: who.email,
    name: who.name,
    brand,
    // Google only returns a refresh token when it issues one; a re-sign-in keeps the old.
    rt: tokens.refresh_token || previous?.rt || "",
    channels: channel
      ? [{ id: channel.id, title: channel.title, handle: channel.handle, thumbnail: channel.thumbnail }]
      : (previous?.channels ?? []),
    addedAt: Date.now(),
  };
  const { vault: next, full } = upsertAccount(vault, entry);

  const res = full ? NextResponse.redirect(`${origin}/studio?accounts=full`) : back();
  if (full) {
    res.cookies.delete(STATE_COOKIE);
    res.cookies.delete(AUTH_INFO_COOKIE);
  }
  res.cookies.set(ACCOUNTS_COOKIE, sealVault(next), vaultCookieOptions);
  res.cookies.set(SESSION_COOKIE, newSessionValue(who.email, tokens.refresh_token, brand), sessionCookieOptions);
  return res;
}
