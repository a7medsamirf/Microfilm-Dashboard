import { NextResponse } from "next/server";
import { getSession, originOf, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { clearReachCache, createReportingJob, REACH_REPORT_TYPE, REPORT_TYPE } from "@/lib/studio";

/**
 * Owner-only: creates one bulk-report job. Reports start appearing ~24-48h later.
 * `type=reach` creates the thumbnail-impressions report (channel_reach_basic_a1);
 * anything else creates the channel activity report (channel_basic_a2).
 */
export async function POST(req: Request) {
  const origin = originOf(req);
  const form = await req.formData().catch(() => null);
  const kind = String(form?.get("type") ?? "basic");
  const anchor = kind === "reach" ? "#reach" : "#reporting";
  const done = (q: string) => NextResponse.redirect(`${origin}/studio?reporting=${q}${anchor}`, 303);
  if (studioMock()) return done("mock");
  const session = await getSession();
  const rt = session && refreshTokenFor(session);
  if (!session || !rt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const token = await refreshAccessToken(rt);
    if (kind === "reach") {
      await createReportingJob(token, REACH_REPORT_TYPE, "microfilm-dashboard reach");
      clearReachCache();
    } else {
      await createReportingJob(token, REPORT_TYPE, "microfilm-dashboard channel basic");
    }
    return done(kind === "reach" ? "reach_created" : "created");
  } catch {
    return done(kind === "reach" ? "reach_failed" : "failed");
  }
}
