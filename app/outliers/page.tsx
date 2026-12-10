import { OutliersBoard, type OutlierGroup, type AnalyticsOutlier } from "@/components/vidiq/outliers";
import type { OutlierVideo } from "@/lib/vidiq";
import { getChannelUploads, resolveChannelId, ytConfigured, ytMocked } from "@/lib/youtube";
import { readTracked } from "@/lib/competitors";
import { getDashboard } from "@/lib/home-data";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

/** Uploads read per channel. 60 costs 2 playlist pages + 2 videos.list pages (~4 quota units). */
const PER_CHANNEL = 60;

const lean = (v: {
  id: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  views: number;
  durationSec: number;
  thumbnail?: string;
}): OutlierVideo => ({
  id: v.id,
  title: v.title,
  channelTitle: v.channelTitle,
  publishedAt: v.publishedAt,
  views: v.views,
  durationSec: v.durationSec,
  thumbnail: v.thumbnail ?? "",
});

export default async function OutliersPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();

  if (configured) {
    const ownId = await resolveChannelId();
    const { channels: tracked } = await readTracked();
    const channels = [
      ...(ownId ? [{ id: ownId, title: "", own: true }] : []),
      ...tracked.map((c) => ({ id: c.id, title: c.title, own: false })),
    ];
    const lists = await Promise.all(channels.map((c) => getChannelUploads(c.id, PER_CHANNEL)));
    const groups: OutlierGroup[] = channels
      .map((c, i) => ({ id: c.id, title: c.title, own: c.own, videos: lists[i].map(lean) }))
      .filter((g) => g.videos.length > 0);
    return <OutliersBoard configured groups={groups} analyticsRows={null} mock={ytMocked()} perChannel={PER_CHANNEL} />;
  }

  // No YouTube key: the top videos Analytics returned for the selected channel.
  const data = await getDashboard();
  const views = data.videos.map((v) => v.views).filter((n): n is number => n !== null && n > 0);
  const median = views.length ? [...views].sort((a, b) => a - b)[Math.floor(views.length / 2)] : 0;
  const analyticsRows: AnalyticsOutlier[] = data.videos
    .filter((v) => v.views !== null)
    .map((v) => ({
      title: v.title,
      views: v.views ?? 0,
      kind: v.kind,
      multiple: median ? Math.round(((v.views ?? 0) / median) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.multiple - a.multiple);
  return (
    <OutliersBoard
      configured={false}
      groups={[]}
      analyticsRows={{ rows: analyticsRows, median }}
      mock={false}
      perChannel={0}
    />
  );
}
