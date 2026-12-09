/**
 * Fetch his uploads and hand them to buildFirst48. Cached with the uploads themselves
 * (lib/youtube revalidates for a few hours), so the home page costs no extra quota.
 */
import { buildFirst48, type First48Report } from "@/lib/first48";
import { getChannelUploads, resolveChannelId, ytConfigured } from "@/lib/youtube";

export async function getFirst48(): Promise<First48Report | null> {
  if (!ytConfigured()) return null;
  const channelId = await resolveChannelId().catch(() => null);
  if (!channelId) return null;
  const uploads = await getChannelUploads(channelId, 30).catch(() => []);
  if (uploads.length === 0) return null;
  return buildFirst48(
    uploads.map((v) => ({
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      views: v.views,
      publishedAt: v.publishedAt,
      durationSec: v.durationSec,
    })),
  );
}
