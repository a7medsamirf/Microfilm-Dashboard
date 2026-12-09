/**
 * شورتس مقابل فيديوهات طويلة: إجابة يوتيوب نفسه، مش "أي حاجة مش شورتس تبقى طويلة".
 *
 * Shorts vs long-form, decided by what YouTube says about each video instead of by
 * "everything that is not SHORTS is long-form". That rule is what turned an empty or
 * unanswered split into «٠ شورتس · ١٠٠٪ طويلة» on the home card: a failed query, an
 * empty answer, or a value the code did not recognise all landed in the long-form slice.
 *
 * Three sources, in order of authority:
 *   1. Analytics' `creatorContentType` for the whole channel (one row per type).
 *   2. The same dimension per video, summed over the videos of the window.
 *   3. The video's own length (3 minutes or less is a Short), used only when YouTube
 *      did not name a type.
 *
 * Anything YouTube did not classify is `unknown` and is never counted as long-form.
 */

export type ContentKind = "short" | "long";

/** creatorContentType values that mean long-form content. */
const LONG_TYPES = new Set(["VIDEO_ON_DEMAND", "LIVE_STREAM", "LIVE_STREAMED_VIDEO_ON_DEMAND"]);
/** creatorContentType values that mean a Short. */
const SHORT_TYPES = new Set(["SHORTS"]);

/** YouTube's own length limit for a Short. */
export const SHORT_MAX_SEC = 180;

/** Null when YouTube did not say: UNSPECIFIED, STORY, an unknown value, a missing column. */
export function kindFromContentType(raw: unknown): ContentKind | null {
  const type = String(raw ?? "").trim().toUpperCase();
  if (SHORT_TYPES.has(type)) return "short";
  if (LONG_TYPES.has(type)) return "long";
  return null;
}

/** Null when the length is not known (0 or missing), so it is never guessed. */
export function kindFromDuration(sec: number | null | undefined): ContentKind | null {
  const value = Number(sec);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value <= SHORT_MAX_SEC ? "short" : "long";
}

export interface SplitTotals {
  shorts: number;
  long: number;
  /** Views YouTube did not classify. Reported so it is never mistaken for long-form. */
  unknown: number;
  /** How many rows fed the total. */
  rows: number;
}

const empty = (): SplitTotals => ({ shorts: 0, long: 0, unknown: 0, rows: 0 });

/** One row per creatorContentType, as Analytics returns it. */
export function splitFromContentTypes(rows: { type: string; views: number }[]): SplitTotals | null {
  const total = empty();
  for (const row of rows) {
    const views = Number(row.views) || 0;
    const kind = kindFromContentType(row.type);
    total.rows += 1;
    if (kind === "short") total.shorts += views;
    else if (kind === "long") total.long += views;
    else total.unknown += views;
  }
  // Nothing recognised means YouTube did not answer the question, not that there are no Shorts.
  return total.shorts > 0 || total.long > 0 ? total : null;
}

/** One row per video of the window, with its views and whatever kind is known for it. */
export function splitFromVideos(rows: { kind: ContentKind | null; views: number }[]): SplitTotals | null {
  const total = empty();
  for (const row of rows) {
    const views = Number(row.views) || 0;
    total.rows += 1;
    if (row.kind === "short") total.shorts += views;
    else if (row.kind === "long") total.long += views;
    else total.unknown += views;
  }
  return total.shorts > 0 || total.long > 0 ? total : null;
}

/**
 * The split the card should show.
 *
 * The channel-wide answer wins, with one exception: when it says «no Shorts at all» and
 * the per-video pass found Shorts with views, the per-video answer is the one that
 * matches what the videos list already shows. A total that has no Shorts row is the one
 * answer worth double-checking, because that is exactly what a broken split looks like.
 */
export function chooseSplit(byType: SplitTotals | null, byVideo: SplitTotals | null): SplitTotals | null {
  if (byType && byType.shorts > 0) return byType;
  if (byVideo && byVideo.shorts > 0) return byVideo;
  return byType ?? byVideo;
}
