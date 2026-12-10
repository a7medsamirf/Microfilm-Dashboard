import { CompetitorsPage, type LiveCompetitor } from "@/components/vidiq/competitors";
import { TrackedCompetitors } from "@/components/vidiq/tracked-competitors";
import { readTracked } from "@/lib/competitors";
import { getChannelStats, getChannelUploads, getChannels, ytConfigured, ytMocked } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

/**
 * Competitors come from the list he adds himself and nowhere else: the sheet's
 * competitors tab is gone. A channel YouTube could not answer for is left out instead
 * of being shown with zeros.
 */
export default async function Page() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  const { channels } = await readTracked();

  let own: LiveCompetitor["channel"] | null = null;
  let live: LiveCompetitor[] = [];
  if (configured && channels.length > 0) {
    const [ownStats, stats] = await Promise.all([
      getChannelStats(false),
      getChannels(channels.map((c) => c.id), 3600).catch(() => []),
    ]);
    own = ownStats;
    const latest = await Promise.all(channels.map((c) => getChannelUploads(c.id, 1).catch(() => [])));
    live = stats.map((channel) => {
      const index = channels.findIndex((c) => c.id === channel.id);
      const video = (index >= 0 ? latest[index]?.[0] : null) ?? null;
      return {
        channel,
        latestTitle: video?.title ?? null,
        latestThumb: video?.thumbnail ?? null,
        latestViews: video?.views ?? null,
        latestId: video?.id ?? null,
      };
    });
  } else if (configured) {
    own = await getChannelStats(false).catch(() => null);
  }

  return (
    <div className="space-y-6">
      <TrackedCompetitors />
      <CompetitorsPage configured={configured} mocked={ytMocked()} own={own} live={live} />
    </div>
  );
}
