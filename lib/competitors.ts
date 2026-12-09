/**
 * Channels he wants to watch: another Arabic recap channel, added by handle or link.
 * Pure helpers only; the fetching lives in the API route.
 */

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
