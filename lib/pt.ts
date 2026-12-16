/**
 * أيام YouTube Analytics بتوقيت المحيط الهادي، مش UTC.
 *
 * Google's own words: "All dates refer to the time period beginning at 12:00AM Pacific
 * time (UTC-7 or UTC-8) and ending at 11:59PM Pacific time on the specified day."
 *
 * This app used to build every Analytics window with `new Date().toISOString()`, which is
 * UTC. Cairo is 9-10 hours ahead of Pacific, so for a stretch of every Cairo day the UTC
 * date and the Analytics date disagree by one: the window then either asks for a day
 * Analytics has not reached yet, or stops one day short of the day he just had. Every date
 * this app sends to Analytics, or compares against an Analytics answer, now comes from here.
 *
 * Nothing here depends on the server's own timezone, so a Vercel function in UTC and a
 * laptop in Cairo produce the same window.
 */

export const ANALYTICS_TZ = "America/Los_Angeles";
export const CAIRO_TZ = "Africa/Cairo";

const DAY = 86_400_000;

const dayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: ANALYTICS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Pacific-Time calendar day of one instant, as YYYY-MM-DD. */
export function ptDay(date: Date = new Date()): string {
  const parts = dayParts.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** YYYY-MM-DD plus or minus whole days. Pure calendar arithmetic, no timezone involved. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1) + n * DAY).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function dayDiff(from: string, to: string): number {
  const at = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  return Math.round((at(to) - at(from)) / DAY);
}

/**
 * The last day Analytics can hold: yesterday in Pacific Time.
 *
 * Analytics also lags 48-72 hours behind, so the day this returns may still have no rows.
 * Callers treat a missing row as "not yet", never as zero.
 */
export function analyticsEnd(now: Date = new Date()): string {
  return ptDay(new Date(now.getTime() - DAY));
}

/** A window `days` long that ends yesterday in Pacific Time. */
export function analyticsWindow(days: number, now: Date = new Date()): { startDate: string; endDate: string } {
  const endDate = analyticsEnd(now);
  return { startDate: addDays(endDate, -(Math.max(1, days) - 1)), endDate };
}

const clockParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: CAIRO_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** The Cairo wall clock of one instant, "HH:MM". A publish hour, not a duration. */
export function cairoClock(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const parts = clockParts.formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")}`;
}

/** The Cairo calendar day of one instant, YYYY-MM-DD. */
export function cairoDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
