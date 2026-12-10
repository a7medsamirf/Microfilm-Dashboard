import { DnaBoard, type DnaChannelCard, type DnaSource } from "@/components/vidiq/dna";
import { readTracked } from "@/lib/competitors";
import { analyzeDna, breakoutRows, type DnaVideo } from "@/lib/dna";
import {
  getChannelUploadsDetailed,
  getChannels,
  resolveChannelId,
  ytConfigured,
  type YtChannel,
  type YtError,
  type YtVideo,
} from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

/**
 * Competitor DNA reads the last 50 uploads of every channel he tracks plus his own, all
 * from YouTube. An uploads-playlist read is about 3 quota units per channel, so the whole
 * page costs well under 30.
 *
 * The list of channels is his own (the competitors page); nothing here picks channels for
 * him, and a channel that YouTube could not answer for is reported instead of being drawn
 * as a channel with no videos.
 */
const MAX_UPLOADS = 50;

function toDnaVideo(video: YtVideo): DnaVideo {
  return {
    id: video.id,
    title: video.title,
    views: video.views,
    publishedAt: video.publishedAt,
    durationSec: video.durationSec,
    thumbnail: video.thumbnail,
  };
}

export default async function DnaPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  const { channels: tracked } = await readTracked();

  let error: YtError | null = null;
  let ownCard: DnaChannelCard | null = null;
  let cards: DnaChannelCard[] = [];
  let pooled: YtVideo[] = [];
  let readOwn = 0;
  let readThem = 0;

  if (configured) {
    const ownId = await resolveChannelId().catch(() => null);
    const ids = tracked.map((channel) => channel.id);
    const stats: YtChannel[] = ids.length ? await getChannels(ids, 3600).catch(() => []) : [];
    const subsById = new Map(stats.map((channel) => [channel.id, channel.subscribers]));

    const reads = await Promise.all([
      ownId ? getChannelUploadsDetailed(ownId, MAX_UPLOADS, 21600) : Promise.resolve({ videos: [], error: null }),
      ...tracked.map((channel) => getChannelUploadsDetailed(channel.id, MAX_UPLOADS, 21600)),
    ]);

    for (const read of reads) if (read.error && !error) error = read.error;

    if (!error) {
      const ownVideos = reads[0]?.videos ?? [];
      readOwn = ownVideos.length;
      if (ownVideos.length) {
        ownCard = {
          id: ownId ?? "own",
          title: stats.find((channel) => channel.id === ownId)?.title ?? "",
          subscribers: ownId ? (subsById.get(ownId) ?? null) : null,
          patterns: analyzeDna(ownVideos.map(toDnaVideo)),
          breakouts: breakoutRows(ownVideos.map(toDnaVideo)),
        };
      }

      cards = tracked.map((channel, index) => {
        const videos = reads[index + 1]?.videos ?? [];
        readThem += videos.length;
        pooled = [...pooled, ...videos];
        const dna = videos.map(toDnaVideo);
        return {
          id: channel.id,
          title: stats.find((stat) => stat.id === channel.id)?.title || channel.title,
          subscribers: subsById.get(channel.id) ?? null,
          patterns: analyzeDna(dna),
          breakouts: breakoutRows(dna),
        };
      });
    }
  }

  const them = pooled.length ? analyzeDna(pooled.map(toDnaVideo)) : null;
  const source: DnaSource = !configured
    ? "none"
    : error
      ? "error"
      : cards.some((card) => card.patterns.enough) || Boolean(ownCard?.patterns.enough)
        ? "api"
        : "empty";

  return (
    <DnaBoard
      own={ownCard}
      channels={cards}
      them={them}
      source={source}
      error={error ? { code: error.code, message: error.message, reason: error.reason } : null}
      readOwn={readOwn}
      readThem={readThem}
      hasChannels={tracked.length > 0}
    />
  );
}
