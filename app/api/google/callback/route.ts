import { NextResponse } from "next/server";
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
  if (!isOwner(who.email)) {
    return back("owner", { reason: "owner", got: who.email, want: maskedOwners(), source: who.source });
  }

  const res = back();
  res.cookies.set(SESSION_COOKIE, newSessionValue(who.email, tokens.refresh_token), sessionCookieOptions);
  return res;
}
