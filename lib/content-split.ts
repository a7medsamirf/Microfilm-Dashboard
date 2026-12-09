/**
 * شورتس مقابل فيديوهات طويلة: إجابة يوتيوب نفسه، مش "أي حاجة مش شورتس تبقى طويلة".
 *
 * Shorts vs long-form, decided by what YouTube says about each video instead of by
 * "everything that is not SHORTS is long-form". That rule is what turned an empty or
 * unanswered split into «٠ شورتس · ١٠٠٪ طويلة» on the home card: a failed query, an
 * empty answer, or a value the code did not recognise all landed in the long-form slice.
 *
 * Two answers exist, and they do not always agree:
 *   1. The type of each video of the window, from the same per-video map the video list on
 *      the same card is typed with. This is the one the card shows, because it is the only
 *      one that can be checked against the list beside it.
 *   2. Analytics' `creatorContentType` for the whole channel (one row per type). It is a
 *      fallback for when no video could be typed, and it is only trusted when it names
 *      both sides: an answer with a single side is the shape a broken split has.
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
  /**
   * shorts + long: exactly the views the two slices count, so the card's total can never be
   * a number the slices beside it do not add up to.
   */
  counted: number;
}

const empty = (): SplitTotals => ({ shorts: 0, long: 0, unknown: 0, rows: 0, counted: 0 });

/** Closes a total: `counted` is whatever the two slices hold, never a wider figure. */
const close = (total: SplitTotals): SplitTotals | null => {
  total.counted = total.shorts + total.long;
  return total.counted > 0 ? total : null;
};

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
  return close(total);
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
  return close(total);
}

/**
 * The split the card should show.
 *
 * The per-video answer wins whenever it recognised anything, because it is built from the
 * same types the video list on the card shows: the two can no longer disagree, and the
 * total is the sum of the videos it counted.
 *
 * The channel-wide answer is only a fallback for when no video could be typed, and only
 * when it names both sides. A channel-wide answer missing one side is exactly what a
 * broken split looks like, so it is never used to say «no Shorts» or «no long-form».
 *
 * Nothing recognised on either side returns null: the card then falls back to the video
 * list it is already showing instead of printing a number nobody answered for.
 */
export function chooseSplit({
  byVideo,
  byType,
}: {
  byVideo: SplitTotals | null;
  byType: SplitTotals | null;
}): SplitTotals | null {
  if (byVideo && byVideo.counted > 0) return byVideo;
  if (byType && byType.shorts > 0 && byType.long > 0) return byType;
  return null;
}

/**
 * The split of one window, from the two answers Analytics gives.
 *
 * `videos` is the 28-day per-video report and `kinds` is the map the video list on the card is
 * typed with, so the doughnut is counting exactly the videos the list shows. `byTypeRows` is
 * Analytics' channel-wide answer, kept only as the fallback `chooseSplit` describes.
 */
export function splitForVideos(
  videos: { id: string; views: number }[],
  kinds: Map<string, ContentKind>,
  byTypeRows: { type: string; views: number }[],
): SplitTotals | null {
  return chooseSplit({
    byVideo: splitFromVideos(videos.map((v) => ({ kind: kinds.get(v.id) ?? null, views: v.views }))),
    byType: splitFromContentTypes(byTypeRows),
  });
}
