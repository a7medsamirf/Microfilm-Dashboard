/**
 * One place for everything about the Google Sheet.
 *
 * The tab gids are already filled in, so the only thing to set up once is
 * publishing the sheet (see README-DEPLOY-AR.md). After that the dashboard
 * reads it server-side and re-caches every 10 minutes.
 */

export const SHEET_ID =
  process.env.SHEET_ID?.trim() || "12qYZhKXdWvIkdEM64I78fJCxEnbYWoz5cmEMNLcldwY";

/** Public id from "File > Share > Publish to web". Optional: see sheets.ts for the fallbacks. */
export const SHEET_PUB_ID = (process.env.SHEET_PUB_ID || "").trim();

export const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`;

/**
 * The channel the Sheet's numbers belong to. The Sheet is one channel's hand-kept log, so
 * the home page may show it only for this channel. Defaults to YOUTUBE_CHANNEL_ID, then to
 * the MicroFilm channel the shipped snapshot was taken from.
 */
export const SHEET_CHANNEL_ID =
  (process.env.SHEET_CHANNEL_ID || process.env.YOUTUBE_CHANNEL_ID || "UCZ-jJx1cwoeMPWUONA3eO-w").trim();

/** How long the home page's Analytics answer stays cached, in minutes. */
export const HOME_CACHE_MINUTES = Number(process.env.HOME_CACHE_MINUTES || 30);

/** How long a fetched tab stays cached, in seconds. */
export const REVALIDATE_SECONDS = Number(process.env.REVALIDATE_SECONDS || 600);

export const TABS = [
  { key: "summary", gid: "603436873", name: "الملخص" },
  { key: "topics", gid: "734074077", name: "المواضيع" },
  { key: "videos", gid: "1082519876", name: "الفيديوهات" },
  { key: "competitors", gid: "1585332146", name: "المنافسين" },
  { key: "log", gid: "1732631796", name: "سجل_الأرقام" },
] as const;

export type TabConfig = (typeof TABS)[number];
