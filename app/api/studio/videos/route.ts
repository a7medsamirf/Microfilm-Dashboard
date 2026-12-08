import { NextResponse } from "next/server";
import { getSession, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { loadVideoStats, mockVideoStats, toVideoStatsDays } from "@/lib/video-table";

/**
 * Owner-only: every video on the channel with its own numbers for one period.
 * The outliers page renders its table from this route, so the period can change without a reload.
 */
export async function GET(req: Request) {
  const days = toVideoStatsDays(new URL(req.url).searchParams.get("days"));
  if (studioMock()) return NextResponse.json({ ok: true, days, data: mockVideoStats(days) });

  const session = await getSession();
  const rt = session && refreshTokenFor(session);
  if (!session || !rt) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  try {
    const token = await refreshAccessToken(rt);
    return NextResponse.json({ ok: true, days, data: await loadVideoStats(token, days) });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: message === "invalid_grant" ? "invalid_grant" : "api", detail: message },
      { status: 502 },
    );
  }
}
