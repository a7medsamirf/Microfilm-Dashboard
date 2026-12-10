import { AuditBoard, type AuditSource } from "@/components/vidiq/audit";
import { auditChannel } from "@/lib/audit";
import {
  getChannelStats,
  getChannelUploadsDetailed,
  resolveChannelId,
  ytConfigured,
  type YtError,
} from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

/**
 * One pass over the channel's own uploads, instead of one video at a time on the SEO page.
 *
 * 200 videos cost about 9 quota units (four playlist pages plus four videos.list calls),
 * and the reads are cached for six hours. When YouTube fails the page says so; it never
 * shows the previous report as if it were current.
 */
const MAX_UPLOADS = 200;

export default async function AuditPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  let error: YtError | null = null;
  let summary = null;
  let channelTitle = "";
  let readAny = false;

  if (configured) {
    const channelId = await resolveChannelId().catch(() => null);
    if (channelId) {
      const [read, stats] = await Promise.all([
        getChannelUploadsDetailed(channelId, MAX_UPLOADS, 21600),
        getChannelStats(false).catch(() => null),
      ]);
      error = read.error;
      channelTitle = stats?.title ?? "";
      readAny = read.videos.length > 0;
      summary = readAny ? auditChannel(read.videos) : null;
    }
  }

  const source: AuditSource = !configured ? "none" : error ? "error" : summary ? "api" : "empty";

  return (
    <AuditBoard
      summary={summary}
      source={source}
      error={error ? { code: error.code, message: error.message, reason: error.reason } : null}
      channelTitle={channelTitle}
    />
  );
}
