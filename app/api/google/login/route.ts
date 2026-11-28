import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { authUrl, googleConfig, originOf, seal, STATE_COOKIE } from "@/lib/google-auth";

export async function GET(req: Request) {
  const origin = originOf(req);
  if (!googleConfig().ready) return NextResponse.redirect(`${origin}/studio`);
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authUrl(origin, state));
  res.cookies.set(STATE_COOKIE, seal({ state, exp: Date.now() + 10 * 60_000 }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
