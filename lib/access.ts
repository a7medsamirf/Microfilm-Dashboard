/**
 * One gate for every screen and every route that shows his data.
 *
 * The dashboard reads one account's YouTube Analytics, Studio and stored pipeline, so
 * every screen and every route that touches them answers only to a signed-in owner.
 * With no session they return a 401 and nothing else: no numbers, no channel name, no
 * stored cards, and nothing read from a cache or a saved copy on the way out.
 */
import { NextResponse } from "next/server";
import { getSession, type Session } from "@/lib/google-auth";

export const NO_STORE = { "cache-control": "no-store" } as const;

/** The signed-in owner, or null. Never throws: a broken cookie is no session. */
export async function currentSession(): Promise<Session | null> {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

/** What a data route answers with no session: the reason and nothing else. */
export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
}

/**
 * Demo data may stand in for a session in local development, never in a deployed build.
 * A visitor with no session gets the sign-in card even when YOUTUBE_MOCK is set.
 */
export function demoWithoutSession(): boolean {
  return process.env.YOUTUBE_MOCK === "1" && process.env.NODE_ENV !== "production";
}
