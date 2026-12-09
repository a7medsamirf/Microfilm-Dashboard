/**
 * القنوات اللي بيضيفها بنفسه: قناة ملخصات عربية تانية، باللينك أو الـ @هاندل.
 *
 * The list he keeps is the only competitor source now (the sheet's competitors tab is
 * gone). Only the ids are stored; the numbers are read from YouTube on every visit,
 * because a competitor's stats are exactly the thing that changes without him doing
 * anything.
 */
import { readDoc, type StoreKind } from "@/lib/store";
import { getChannelUploads, getChannels, ytConfigured } from "@/lib/youtube";

export interface TrackedChannel {
  id: string;
  title: string;
  handle?: string;
  addedAt: string;
}

export interface TrackedDoc {
  channels: TrackedChannel[];
  updatedAt: string;
}

/** What one competitor's latest uploads look like on the page. */
export interface CompetitorRow {
  channel: TrackedChannel;
  subscribers: number | null;
  /** Median views/day across their recent uploads. */
  medianViewsPerDay: number | null;
  videos: Array<{
    id: string;
    title: string;
    views: number;
    publishedAt: string;
    viewsPerDay: number;
    isShort: boolean;
  }>;
}

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

/** The store key the list lives under. */
export const TRACKED_KEY = "competitors";

/**
 * Turns whatever he pastes into a channel id or a handle:
 * a channel link, a @handle, a /c/ or /user/ link, or a bare UC id.
 */
export function parseChannelInput(input: string): { id?: string; handle?: string } | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  if (CHANNEL_ID.test(raw)) return { id: raw };
  const byChannel = raw.match(/\/channel\/(UC[A-Za-z0-9_-]{22})/);
  if (byChannel) return { id: byChannel[1] };
  const byAt = raw.match(/(?:youtube\.com\/)?@([A-Za-z0-9._-]{3,40})/);
  if (byAt) return { handle: byAt[1] };
  const byPath = raw.match(/youtube\.com\/(?:c|user)\/([A-Za-z0-9._-]{3,40})/);
  if (byPath) return { handle: byPath[1] };
  if (/^[A-Za-z0-9._-]{3,40}$/.test(raw)) return { handle: raw };
  return null;
}

export const MAX_COMPETITORS = 8;

/** The channels he added, plus where the list itself is stored. */
export async function readTracked(): Promise<{ channels: TrackedChannel[]; store: StoreKind }> {
  const { value, store } = await readDoc<TrackedDoc>(TRACKED_KEY);
  return { channels: value?.channels ?? [], store };
}

const viewsPerDay = (views: number, publishedAt: string) => {
  const at = new Date(publishedAt).getTime();
  const days = Number.isFinite(at) ? Math.max((Date.now() - at) / 86400_000, 1 / 24) : 1;
  return Math.round(views / days);
};

const median = (values: number[]) => {
  const nums = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
};

/** Each tracked channel with its live stats and latest uploads. */
export async function buildCompetitorRows(channels: TrackedChannel[]): Promise<CompetitorRow[]> {
  if (!ytConfigured() || channels.length === 0) {
    return channels.map((channel) => ({ channel, subscribers: null, medianViewsPerDay: null, videos: [] }));
  }
  const stats = await getChannels(channels.map((c) => c.id), 3600).catch(() => []);
  const subsById = new Map(stats.map((c) => [c.id, c.subscribers]));
  const rows: CompetitorRow[] = [];
  for (const channel of channels) {
    const uploads = await getChannelUploads(channel.id, 8).catch(() => []);
    const videos = uploads.map((v) => ({
      id: v.id,
      title: v.title,
      views: v.views,
      publishedAt: v.publishedAt,
      viewsPerDay: viewsPerDay(v.views, v.publishedAt),
      isShort: v.durationSec > 0 && v.durationSec <= 180,
    }));
    rows.push({
      channel: { ...channel, title: stats.find((c) => c.id === channel.id)?.title || channel.title },
      subscribers: subsById.get(channel.id) ?? null,
      medianViewsPerDay: median(videos.map((v) => v.viewsPerDay)),
      videos,
    });
  }
  return rows;
}
