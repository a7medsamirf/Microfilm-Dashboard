import { LiveStats } from "@/components/vidiq/stats";
import { getChannelStats, ytConfigured } from "@/lib/youtube";
import { getDashboard } from "@/lib/home-data";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export default async function StatsPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  const [initial, data] = await Promise.all([
    configured ? getChannelStats(false) : Promise.resolve(null),
    getDashboard(),
  ]);
  return (
    <LiveStats
      configured={configured}
      initial={
        initial
          ? { subscribers: initial.subscribers, views: initial.views, videoCount: initial.videoCount, title: initial.title }
          : null
      }
      analyticsFallback={{
        subscribers: data.metrics.subscribers,
        views28: data.metrics.views28,
        updatedAt: data.metrics.updatedAt,
      }}
    />
  );
}
