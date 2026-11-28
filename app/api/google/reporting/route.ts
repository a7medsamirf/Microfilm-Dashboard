import { NextResponse } from "next/server";
import { getSession, originOf, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { createReportingJob } from "@/lib/studio";

/** Owner-only: creates one bulk-report job (channel_basic_a2). Reports start appearing ~24-48h later. */
export async function POST(req: Request) {
  const origin = originOf(req);
  const done = (q: string) => NextResponse.redirect(`${origin}/studio?reporting=${q}#reporting`, 303);
  if (studioMock()) return done("mock");
  const session = await getSession();
  const rt = session && refreshTokenFor(session);
  if (!session || !rt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    await createReportingJob(await refreshAccessToken(rt));
    return done("created");
  } catch {
    return done("failed");
  }
}
