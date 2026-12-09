/**
 * The first 48 hours: a new upload is compared with the channel's own median views per day
 * from the videos that are past that window. Pure functions; the fetching lives in
 * lib/first48-server.ts.
 *
 * Views per day is used because it is the one number available for any video from the Data
 * API alone. CTR is not used here: it only exists in the Analytics reach report, which the
 * studio page owns, and pulling it per video for the home page would spend Analytics quota
 * on every visit. The card says so rather than implying it looked.
 */

export interface UploadLite {
  id: string;
  title: string;
  thumbnail?: string;
  views: number;
  publishedAt: string;
  durationSec?: number;
}

export interface First48Row {
  id: string;
  title: string;
  thumbnail?: string;
  /** Hours since it went up, rounded. */
  hours: number;
  views: number;
  viewsPerDay: number;
  /** viewsPerDay / channel median, so 1 means "exactly the channel's usual pace". */
  ratio: number;
  status: "below" | "on" | "above";
  isShort: boolean;
}

export interface First48Report {
  /** Videos inside the window, worst ratio first. */
  rows: First48Row[];
  /** Median views/day of the videos past the window. */
  median: number;
  /** How many videos that median was built from. */
  baseline: number;
}

export const WINDOW_HOURS = 48;
/** Below this share of the channel's usual pace, a new upload is called out. */
export const BELOW_RATIO = 0.7;

const HOUR = 3600_000;

function median(values: number[]): number {
  const nums = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

export function buildFirst48(uploads: UploadLite[], now = Date.now()): First48Report {
  const rows: Array<UploadLite & { hours: number; viewsPerDay: number }> = [];
  for (const upload of uploads) {
    const at = new Date(upload.publishedAt).getTime();
    if (!Number.isFinite(at)) continue;
    const hours = (now - at) / HOUR;
    if (hours < 0) continue;
    const days = Math.max(hours / 24, 1 / 24);
    rows.push({ ...upload, hours, viewsPerDay: upload.views / days });
  }

  const baseline = rows.filter((row) => row.hours > WINDOW_HOURS).slice(0, 20);
  const medianVpd = Math.round(median(baseline.map((row) => row.viewsPerDay)));

  const fresh = rows
    .filter((row) => row.hours <= WINDOW_HOURS)
    .map<First48Row>((row) => {
      const ratio = medianVpd > 0 ? row.viewsPerDay / medianVpd : 0;
      return {
        id: row.id,
        title: row.title,
        thumbnail: row.thumbnail,
        hours: Math.round(row.hours),
        views: row.views,
        viewsPerDay: Math.round(row.viewsPerDay),
        ratio: Math.round(ratio * 100) / 100,
        status: medianVpd === 0 ? "on" : ratio < BELOW_RATIO ? "below" : ratio >= 1 ? "above" : "on",
        isShort: (row.durationSec ?? 0) > 0 && (row.durationSec ?? 0) <= 180,
      };
    })
    .sort((a, b) => a.ratio - b.ratio);

  return { rows: fresh, median: medianVpd, baseline: baseline.length };
}
