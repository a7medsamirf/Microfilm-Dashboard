import { NextResponse } from "next/server";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * Saves one video's thumbnail as a file.
 *
 * A plain download attribute is ignored for a cross-origin URL, so the browser would open the
 * image instead of saving it. This route fetches the thumbnail from YouTube and hands it back
 * with its own Content-Disposition, which every browser treats as a real download.
 * Only YouTube thumbnail URLs are reachable: the id is checked against the video id shape.
 */
const ID_RE = /^[A-Za-z0-9_-]{4,20}$/;
/** Best first: maxres is 1280x720 when YouTube has it, hq always exists. */
const SIZES = ["maxresdefault", "sddefault", "hqdefault", "mqdefault"];

function fileNames(title: string, id: string) {
  const cleaned = title
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  const readable = cleaned || `video-${id}`;
  // ASCII-only fallback for clients that ignore filename*; the Arabic name travels in filename*.
  const ascii = /^[\x20-\x7e]+$/.test(readable) ? `${readable} [${id}]` : `video-${id}`;
  return { ascii, utf8: `${readable} [${id}]` };
}

export async function GET(req: Request) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const url = new URL(req.url);
  const id = (url.searchParams.get("id") ?? "").trim();
  const title = url.searchParams.get("title") ?? "";
  if (!ID_RE.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });

  for (const size of SIZES) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, { cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) continue;
    if (!(res.headers.get("content-type") ?? "").startsWith("image/")) continue;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 1000) continue;

    const names = fileNames(title, id);
    return new NextResponse(bytes, {
      headers: {
        "content-type": "image/jpeg",
        "content-length": String(bytes.byteLength),
        "content-disposition": `attachment; filename="${names.ascii}.jpg"; filename*=UTF-8''${encodeURIComponent(
          `${names.utf8}.jpg`,
        )}`,
        "cache-control": "private, max-age=86400",
      },
    });
  }

  return NextResponse.json({ error: "not_found" }, { status: 404 });
}
