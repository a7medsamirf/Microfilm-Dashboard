import { LiveStats } from "@/components/vidiq/stats";
import { getChannelStats, ytConfigured } from "@/lib/youtube";
import { getDashboardData } from "@/lib/sheets";

export default async function StatsPage() {
  const configured = ytConfigured();
  const [initial, data] = await Promise.all([
    configured ? getChannelStats(false) : Promise.resolve(null),
    getDashboardData(),
  ]);
  return (
    <LiveStats
      configured={configured}
      initial={
        initial
          ? { subscribers: initial.subscribers, views: initial.views, videoCount: initial.videoCount, title: initial.title }
          : null
      }
      sheetFallback={{
        subscribers: data.metrics.subscribers,
        views28: data.metrics.views28,
        updatedAt: data.metrics.updatedAt,
      }}
    />
  );
}
