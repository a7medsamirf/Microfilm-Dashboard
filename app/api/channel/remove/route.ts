import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCOUNTS_COOKIE,
  activeChannel,
  removeAccount,
  sealVault,
  unsealVault,
  vaultCookieOptions,
} from "@/lib/accounts";
import { newSessionValue, SESSION_COOKIE, sessionCookieOptions } from "@/lib/google-auth";
import { currentSession, unauthorized } from "@/lib/access";

/** Forget one account: its refresh token leaves the cookie with it. */
export async function POST(req: Request) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const jar = await cookies();
  const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
  let email = "";
  try {
    const body = (await req.json()) as { email?: string };
    email = typeof body.email === "string" ? body.email : "";
  } catch {
    email = "";
  }
  if (!vault.accounts.some((a) => a.email === email)) {
    return NextResponse.json({ ok: false, error: "unknown_account" }, { status: 400 });
  }
  const next = removeAccount(vault, email);
  const res = NextResponse.json({ ok: true, active: activeChannel(next), accounts: next.accounts.length });
  res.cookies.set(ACCOUNTS_COOKIE, sealVault(next), vaultCookieOptions);
  const keep = next.accounts[0];
  if (keep) {
    res.cookies.set(SESSION_COOKIE, newSessionValue(keep.email, keep.rt, keep.brand ?? false), sessionCookieOptions);
  } else {
    res.cookies.delete(SESSION_COOKIE);
  }
  return res;
}
