import { revalidateTag } from "next/cache";
import { forgetAnalyticsCache } from "@/lib/analytics";
import { resolveOwnChannel } from "@/lib/own-channel";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * Drops the cached YouTube reads (Analytics for the active channel, trending, uploads)
 * so the next render asks Google again instead of reusing the last answer.
 */
export async function POST() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  revalidateTag("youtube", "max");
  const active = await resolveOwnChannel().catch(() => null);
  await forgetAnalyticsCache(active?.id ?? null);
  return Response.json({ ok: true, at: new Date().toISOString() });
}
