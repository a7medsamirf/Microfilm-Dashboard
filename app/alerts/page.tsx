import { AlertsBoard, type AlertItem } from "@/components/vidiq/alerts";
import { ageDays, viewsPerDay } from "@/lib/vidiq";
import { getTrendingNiche, ytConfigured } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export default async function AlertsPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  if (!configured) return <AlertsBoard configured={false} alerts={[]} />;

  const trending = await getTrendingNiche();
  const seen = new Set<string>();
  const alerts: AlertItem[] = [];
  for (const bundle of trending) {
    for (const video of bundle.videos) {
      if (seen.has(video.id)) continue;
      seen.add(video.id);
      const vpd = Math.round(viewsPerDay(video));
      if (vpd < 800) continue;
      alerts.push({
        id: video.id,
        title: video.title,
        thumbnail: video.thumbnail,
        channelTitle: video.channelTitle,
        views: video.views,
        viewsPerDay: vpd,
        ageDays: Math.round(ageDays(video.publishedAt)),
        seed: bundle.query,
        isShort: video.durationSec > 0 && video.durationSec <= 90,
      });
    }
  }
  alerts.sort((a, b) => b.viewsPerDay - a.viewsPerDay);
  return <AlertsBoard configured alerts={alerts.slice(0, 20)} />;
}
