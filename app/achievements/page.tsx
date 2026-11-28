import { AchievementsBoard } from "@/components/vidiq/achievements";
import { buildAchievements } from "@/lib/vidiq";
import { getChannelStats, ytConfigured } from "@/lib/youtube";
import { getDashboardData } from "@/lib/sheets";

export default async function AchievementsPage() {
  const [data, stats] = await Promise.all([
    getDashboardData(),
    ytConfigured() ? getChannelStats(false) : Promise.resolve(null),
  ]);
  const achievements = buildAchievements(
    stats ? { subscribers: stats.subscribers, views: stats.views, videoCount: stats.videoCount } : null,
    data,
  );
  return <AchievementsBoard achievements={achievements} />;
}
