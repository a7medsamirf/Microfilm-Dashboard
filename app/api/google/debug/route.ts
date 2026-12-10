import { NextResponse } from "next/server";
import { getAuthInfo, getSession, googleConfig, maskEmail, maskedOwners, originOf, redirectUri } from "@/lib/google-auth";

/**
 * Diagnostics for the one-time Google setup. Nothing secret is returned: no client id,
 * no secret, no tokens, and the addresses are masked (first three characters + domain).
 */
export async function GET(req: Request) {
  const origin = originOf(req);
  const cfg = googleConfig();
  const session = await getSession().catch(() => null);
  const last = await getAuthInfo().catch(() => null);
  return NextResponse.json(
    {
      ok: cfg.ready,
      config: {
        hasClientIdAndSecret: cfg.hasClient,
        hasOwnerEmail: cfg.hasOwner,
        // The owner addresses are only shown to a signed-in owner: this route has to stay
        // reachable when a sign-in fails, so it gives the setup facts and nothing more.
        ownerEmails: session ? maskedOwners() : [],
        redirectUri: redirectUri(origin),
        // Paste this exact value into Google Cloud -> OAuth client -> Authorized redirect URIs.
        authCallbackUrl: `${origin}/api/google/callback`,
      },
      session: session ? { email: maskEmail(session.email), hasRefreshToken: !!session.rt } : null,
      lastRejectedAttempt: session && last
        ? {
            reason: last.reason,
            returnedEmail: last.got ? maskEmail(last.got) : null,
            configuredOwners: last.want,
            source: last.source ?? null,
            minutesAgo: Math.round((Date.now() - last.at) / 60_000),
          }
        : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
