import { NextRequest } from "next/server";
import { currentSession, unauthorized } from "@/lib/access";

/** Only the real i.ytimg.com file names, nothing free-form. */
const SIZES = new Set(["maxresdefault", "sddefault", "hqdefault", "mqdefault", "default"]);

/** GET /api/youtube/thumbnail?v=<id>&size=maxresdefault — the image as a download. */
export async function GET(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const id = req.nextUrl.searchParams.get("v") || "";
  const size = req.nextUrl.searchParams.get("size") || "hqdefault";
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(id) || !SIZES.has(size)) {
    return new Response("bad request", { status: 400 });
  }
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) return new Response("not found", { status: 404 });
    const bytes = await res.arrayBuffer();
    return new Response(bytes, {
      headers: {
        "content-type": res.headers.get("content-type") ?? "image/jpeg",
        "content-disposition": `attachment; filename="${id}-${size}.jpg"`,
        "cache-control": "public, max-age=86400",
      },
    });
  } catch {
    return new Response("upstream error", { status: 502 });
  }
}
