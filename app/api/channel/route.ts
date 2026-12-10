import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCOUNTS_COOKIE,
  accountForChannel,
  activeChannel,
  sealVault,
  switchChannel,
  unsealVault,
  vaultCookieOptions,
} from "@/lib/accounts";
import { newSessionValue, SESSION_COOKIE, sessionCookieOptions } from "@/lib/google-auth";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * Point every page at another channel.
 *
 * The session cookie is swapped to the account that owns the channel, so the analytics
 * pages ask Google with the right token. Nothing is fetched from YouTube here: the
 * channel list came from the sign-in, so switching costs no quota.
 */
export async function POST(req: Request) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const jar = await cookies();
  const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
  let channelId = "";
  try {
    const body = (await req.json()) as { channelId?: string };
    channelId = typeof body.channelId === "string" ? body.channelId : "";
  } catch {
    channelId = "";
  }
  const { vault: next, ok } = switchChannel(vault, channelId);
  if (!ok) return NextResponse.json({ ok: false, error: "unknown_channel" }, { status: 400 });

  const account = accountForChannel(next, channelId);
  const res = NextResponse.json({ ok: true, active: activeChannel(next) });
  res.cookies.set(ACCOUNTS_COOKIE, sealVault(next), vaultCookieOptions);
  if (account) {
    res.cookies.set(SESSION_COOKIE, newSessionValue(account.email, account.rt, account.brand ?? false), sessionCookieOptions);
  }
  return res;
}
