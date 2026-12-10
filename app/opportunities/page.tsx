import { OpportunitiesBoard, type OpportunitySource } from "@/components/vidiq/opportunities";
import { buildOpportunities, sampleSummary, type OpportunitySeed } from "@/lib/opportunities";
import { getChannels, searchVideosDetailed, ytConfigured, type YtError } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

/**
 * The opportunity finder runs on YouTube searches and nothing else: a handful of niche
 * searches sample what the Arabic recap market is publishing, and every film in that
 * sample is scored. Four searches cost 400 of the 10,000 daily quota units, and the
 * answers are reused for six hours, so opening the page repeatedly is free.
 *
 * When a search fails the page says so with Google's own reason instead of showing the
 * last list it managed to build.
 */
const REVALIDATE = 6 * 3600;

/** The searches that make up the sample. The year is the current one, so it stays useful. */
function nicheQueries(): string[] {
  return [`ملخص فيلم ${new Date().getFullYear()}`, "ملخص فيلم جديد", "ملخص فيلم رعب", "شرح نهاية فيلم"];
}

export default async function OpportunitiesPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  const seeds: OpportunitySeed[] = [];
  let error: YtError | null = null;

  if (configured) {
    const results = await Promise.all(
      nicheQueries().map(async (query) => ({
        query,
        ...(await searchVideosDetailed(query, { days: 120, order: "viewCount", max: 25, revalidate: REVALIDATE })),
      })),
    );
    for (const result of results) {
      if (result.error && !error) error = result.error;
      seeds.push({ query: result.query, videos: result.videos });
    }
  }

  const channelIds = [...new Set(seeds.flatMap((seed) => seed.videos.map((video) => video.channelId)).filter(Boolean))];
  const channels = channelIds.length ? await getChannels(channelIds.slice(0, 50), 3600).catch(() => []) : [];
  const rows = configured && !error ? buildOpportunities(seeds, channels) : [];
  const sample = sampleSummary(seeds);

  const source: OpportunitySource = !configured
    ? "none"
    : error
      ? "error"
      : rows.length
        ? "api"
        : "empty";

  return (
    <OpportunitiesBoard
      rows={rows}
      source={source}
      error={error ? { code: error.code, message: error.message, reason: error.reason } : null}
      searches={sample.searches}
      videos={sample.videos}
    />
  );
}
