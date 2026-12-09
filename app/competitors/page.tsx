import { CompetitorsPage, type LiveCompetitor } from "@/components/vidiq/competitors";
import { SheetCompetitors } from "@/components/vidiq/sheet-competitors";
import { TrackedCompetitors } from "@/components/vidiq/tracked-competitors";
import { getCompetitorLatest, getChannelStats, ytConfigured, ytMocked } from "@/lib/youtube";
import { getDashboardData } from "@/lib/sheets";

export default async function Page() {
  const configured = ytConfigured();
  const data = await getDashboardData();

  let own: LiveCompetitor["channel"] | null = null;
  let live: LiveCompetitor[] = [];
  if (configured) {
    const [ownStats, latest] = await Promise.all([getChannelStats(false), getCompetitorLatest()]);
    own = ownStats;
    live = latest.map(({ channel, video }) => ({
      channel,
      latestTitle: video?.title ?? null,
      latestThumb: video?.thumbnail ?? null,
      latestViews: video?.views ?? null,
      latestId: video?.id ?? null,
    }));
  }

  return (
    <div className="space-y-6">
      <TrackedCompetitors />
      <CompetitorsPage configured={configured} mocked={ytMocked()} own={own} live={live} />
      <SheetCompetitors data={data} />
    </div>
  );
}
