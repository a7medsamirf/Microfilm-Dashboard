import { NextResponse } from "next/server";
import {
  emailFromIdToken,
  exchangeCode,
  googleConfig,
  isOwner,
  newSessionValue,
  originOf,
  safeEqual,
  SESSION_COOKIE,
  sessionCookieOptions,
  STATE_COOKIE,
  unseal,
} from "@/lib/google-auth";

export async function GET(req: Request) {
  const origin = originOf(req);
  const back = (reason?: string) => {
    const res = NextResponse.redirect(`${origin}/studio${reason ? `?auth=${reason}` : ""}`);
    res.cookies.delete(STATE_COOKIE);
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
  if (!tokens.access_token) return back("token");
  const who = emailFromIdToken(tokens.id_token);
  if (!who || !who.verified || !isOwner(who.email)) return back("owner");

  const res = back();
  res.cookies.set(SESSION_COOKIE, newSessionValue(who.email, tokens.refresh_token), sessionCookieOptions);
  return res;
}
