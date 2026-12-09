/**
 * The archive itself: every upload he has, with the film names pulled out of it.
 *
 * One uploads-playlist read (a few quota units) instead of search.list (100), cached for
 * ten minutes in memory. A failed read is never cached as an empty archive: an empty
 * archive would badge every result as new, which is exactly the wrong answer.
 */
import { filmKeys, type Archive, type ArchiveVideo } from "@/lib/archive";
import { getChannelUploads, resolveChannelId, ytConfigured, ytMocked } from "@/lib/youtube";

const TTL_MS = 10 * 60 * 1000;
const FAIL_TTL_MS = 30 * 1000;
const MAX_UPLOADS = 60;

let cached: { value: Archive; at: number; ttl: number } | null = null;

export async function getArchive(fresh = false): Promise<Archive> {
  if (!fresh && cached && Date.now() - cached.at < cached.ttl) return cached.value;

  let channelId: string | null = null;
  let uploads: Awaited<ReturnType<typeof getChannelUploads>> = [];
  if (ytConfigured()) {
    channelId = await resolveChannelId().catch(() => null);
    if (channelId) uploads = await getChannelUploads(channelId, MAX_UPLOADS).catch(() => []);
  }

  const videos: ArchiveVideo[] = uploads.map((video) => ({
    id: video.id,
    title: video.title,
    views: video.views,
    publishedAt: video.publishedAt,
    films: filmKeys(video.title, video.tags ?? []),
  }));

  const value: Archive = {
    builtAt: new Date().toISOString(),
    channelId,
    videos,
    untitled: videos.filter((v) => v.films.length === 0).length,
    ok: videos.length > 0,
    source: ytMocked() ? "mock" : "youtube",
  };
  cached = { value, at: Date.now(), ttl: value.ok ? TTL_MS : FAIL_TTL_MS };
  return value;
}

/** Test hook: forget the cached archive. */
export function clearArchiveCache(): void {
  cached = null;
}
