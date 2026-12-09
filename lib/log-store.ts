/**
 * سجل الأرقام اليومي: بيتكتب لوحده، مش بيتكتب بإيد.
 *
 * Every time a page that reads Analytics renders, the last 28 days it returned are
 * folded into this log: a date that is missing is added, and the newest date (which
 * Analytics is still filling) is rewritten when its numbers moved. Nothing else is
 * touched, so a day that was recorded stays exactly as it was recorded.
 *
 * Storage is the same store the pipeline uses (lib/store.ts): Upstash/Vercel KV when
 * it is configured, a JSON file on disk otherwise. The home page prints which one
 * answered, so a log that only lives in one server's memory is never passed off as
 * permanent.
 */
import { readDoc, storeKind, writeDoc, type StoreKind } from "@/lib/store";

/** One recorded day. */
export interface LogDay {
  /** YYYY-MM-DD, in the channel's Analytics day. */
  date: string;
  /** Views that day. */
  views: number;
  /** Watch hours that day, all formats. */
  hours: number;
  /** Long-form share of those hours, at the 28-day split recorded with the day. */
  hoursLong: number | null;
  /** Total subscribers at the end of that day, when Analytics gave the total. */
  subscribers: number | null;
}

export interface LogEntry extends LogDay {
  /** When this day was written (ISO). */
  at: string;
}

export interface LogDoc {
  channelId: string;
  entries: LogEntry[];
  updatedAt: string;
}

/** Keep about a year. The log builds itself, so trimming old days costs nothing. */
const MAX_DAYS = 400;

const keyFor = (channelId: string) => `log:${channelId}`;

export interface LogRead {
  entries: LogEntry[];
  store: StoreKind;
}

/** The recorded days for one channel, oldest first. */
export async function readLog(channelId: string): Promise<LogRead> {
  if (!channelId) return { entries: [], store: storeKind() };
  const { value, store } = await readDoc<LogDoc>(keyFor(channelId));
  if (!value || value.channelId !== channelId || !Array.isArray(value.entries)) {
    return { entries: [], store };
  }
  return {
    entries: [...value.entries].sort((a, b) => a.date.localeCompare(b.date)),
    store,
  };
}

/**
 * Adds the days Analytics returned and rewrites the newest one when it moved.
 * Returns the full log after the merge, so the caller renders what was stored.
 */
export async function recordLogDays(
  channelId: string,
  days: LogDay[],
): Promise<LogRead & { added: number; updated: number }> {
  const current = await readLog(channelId);
  if (!channelId || days.length === 0) return { ...current, added: 0, updated: 0 };

  const byDate = new Map(current.entries.map((entry) => [entry.date, entry]));
  const newest = days.reduce((max, day) => (day.date > max ? day.date : max), "");
  const at = new Date().toISOString();
  let added = 0;
  let updated = 0;

  for (const day of days) {
    const previous = byDate.get(day.date);
    if (!previous) {
      byDate.set(day.date, { ...day, at });
      added += 1;
      continue;
    }
    // Only the newest day is still moving; older days are final.
    const moved =
      day.date === newest &&
      (previous.views !== day.views ||
        previous.hours !== day.hours ||
        previous.hoursLong !== day.hoursLong ||
        previous.subscribers !== day.subscribers);
    if (moved) {
      byDate.set(day.date, { ...day, at });
      updated += 1;
    }
  }

  if (added === 0 && updated === 0) {
    return { ...current, added, updated };
  }

  const entries = [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_DAYS);
  const store = await writeDoc<LogDoc>(keyFor(channelId), { channelId, entries, updatedAt: at });
  return { entries, store, added, updated };
}
