import { NextResponse } from "next/server";
import { getSession, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { getVideoInsight, mockVideoInsight, VIDEO_ID_RE } from "@/lib/studio";

/**
 * Owner-only: retention curve + YouTube search terms + related videos for one video.
 * The studio page renders the top video on the server; the picker asks this route.
 */
export async function GET(req: Request) {
  const videoId = (new URL(req.url).searchParams.get("video") || "").trim();
  if (!VIDEO_ID_RE.test(videoId)) return NextResponse.json({ error: "bad_video" }, { status: 400 });
  if (studioMock()) return NextResponse.json(mockVideoInsight(videoId));

  const session = await getSession();
  const rt = session && refreshTokenFor(session);
  if (!session || !rt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const token = await refreshAccessToken(rt);
    return NextResponse.json(await getVideoInsight(token, videoId));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { error: message === "invalid_grant" ? "invalid_grant" : "api", detail: message },
      { status: 502 },
    );
  }
}
