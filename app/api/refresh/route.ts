import { revalidateTag } from "next/cache";

/** Drops the cached sheet reads so the next render pulls fresh rows from Google. */
export async function POST() {
  revalidateTag("sheet", "max");
  return Response.json({ ok: true, at: new Date().toISOString() });
}
