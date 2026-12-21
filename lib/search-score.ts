/**
 * The search score, the way vidIQ shows one for a keyword.
 *
 * He sent a vidIQ screenshot: a Keyword Score out of 100 with Volume, Competition and VPH
 * beside it, average/highest views, average subscribers and average age, and the top
 * channels ranking for the term. This module computes the same panel from what the app can
 * actually see: the videos YouTube's search returned for his query, and the subscriber
 * counts the app already fetches for their channels.
 *
 * Two things vidIQ shows are deliberately absent, because search.list cannot answer them:
 *   - search volume as vidIQ means it (how many people search the term). The demand side
 *     here is how fast the videos that rank for it collect views, which is what the app
 *     can measure, and the panel labels it that way.
 *   - VPH as vidIQ means it (views in the last 48 hours, from their own daily tracking).
 *     The app has one snapshot per video, so it reports views per hour since publish.
 *
 * Every number is printed with its inputs next to it, so a score of 61 can be read back to
 * the two medians and the one share that produced it. Pure functions, no fetching.
 */

import { ageDays, median } from "./vidiq";

/** The fields of a result this panel needs. A KeywordVideo and a FilmTopRow both satisfy it. */
export interface SearchScoreVideo {
  views: number;
  viewsPerDay: number;
  subs: number | null;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
}

/** One channel in the results, with the share of the panel's views it holds. */
export interface SearchScoreChannel {
  channelId: string;
  channelTitle: string;
  /** How many of the analysed videos this channel has. */
  videos: number;
  views: number;
  subs: number | null;
  /** views / total views of the sample, 0-1. */
  share: number;
}

export interface SearchScore {
  /** How many videos the numbers are computed from. Always printed with the score. */
  sample: number;
  /** The overall number, 0-100. */
  score: number;
  /** Demand side, 0-100: how fast the ranking videos collect views. */
  volume: number;
  /** Difficulty side, 0-100: how big the channels that rank are. */
  competition: number;
  volumeInputs: {
    medianViewsPerDay: number;
    /** Views/day that scores 100 on this scale. */
    fullScale: number;
  };
  competitionInputs: {
    medianSubs: number | null;
    /** Subscribers that score 100 on the size scale. */
    fullScale: number;
    /** Subscriber count that makes a channel "big" for the share below. */
    bigSubs: number;
    /** Share of the sample whose channel is at or above bigSubs, 0-1. */
    bigShare: number;
  };
  /** The weights the overall score uses, so the panel can show the arithmetic. */
  weights: { volume: number; competition: number };
  medianViews: number;
  averageViews: number;
  highestViews: number;
  averageSubs: number | null;
  averageAgeDays: number;
  /** Median views per hour since publish. Not vidIQ's 48-hour VPH; see the header. */
  medianViewsPerHour: number;
  totalViews: number;
  /** The channels with the most views in the sample, biggest first. */
  topChannels: SearchScoreChannel[];
}

/** Views/day that reaches 100 on the demand scale. */
export const VOLUME_FULL_SCALE = 20_000;
/** Subscribers that reach 100 on the competition size scale. */
export const SUBS_FULL_SCALE = 5_000_000;
/** A channel this big counts as a big channel for the competition share. */
export const BIG_CHANNEL_SUBS = 100_000;
export const SCORE_WEIGHTS = { volume: 0.5, competition: 0.5 } as const;

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

/** Log-scale score: `value` reaching `full` is 100. */
function logScore(value: number, full: number): number {
  if (value <= 0) return 0;
  return clamp(Math.round((Math.log10(1 + value) / Math.log10(1 + full)) * 100));
}

const mean = (values: number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * The panel for one result set.
 *
 * Overall = round(0.5 x Volume + 0.5 x (100 - Competition)). Volume and Competition are
 * each printed with their inputs; nothing is hidden inside the total.
 */
export function searchScore(videos: SearchScoreVideo[], now = Date.now()): SearchScore {
  const sample = videos.length;
  const subs = videos.map((video) => video.subs).filter((n): n is number => n !== null);
  const medianSubs = subs.length ? Math.round(median(subs)) : null;
  const medianVpd = Math.round(median(videos.map((video) => video.viewsPerDay)));
  const bigShare = sample ? subs.filter((n) => n >= BIG_CHANNEL_SUBS).length / sample : 0;

  const volume = logScore(medianVpd, VOLUME_FULL_SCALE);
  const sizePart = medianSubs === null ? 50 : logScore(medianSubs, SUBS_FULL_SCALE);
  const competition = clamp(Math.round(sizePart * 0.6 + bigShare * 100 * 0.4));
  const score = clamp(
    Math.round(volume * SCORE_WEIGHTS.volume + (100 - competition) * SCORE_WEIGHTS.competition),
  );

  const ages = videos.map((video) => ageDays(video.publishedAt, now));
  const hours = videos.map((video, index) => video.views / Math.max(1, ages[index] * 24));

  const byChannel = new Map<string, { channelTitle: string; videos: number; views: number; subs: number | null }>();
  for (const video of videos) {
    const hit = byChannel.get(video.channelId);
    if (hit) {
      hit.videos += 1;
      hit.views += video.views;
      if (hit.subs === null && video.subs !== null) hit.subs = video.subs;
    } else {
      byChannel.set(video.channelId, {
        channelTitle: video.channelTitle,
        videos: 1,
        views: video.views,
        subs: video.subs,
      });
    }
  }
  const totalViews = videos.reduce((sum, video) => sum + video.views, 0);
  const topChannels = [...byChannel.entries()]
    .map(([channelId, entry]) => ({
      channelId,
      channelTitle: entry.channelTitle,
      videos: entry.videos,
      views: entry.views,
      subs: entry.subs,
      share: totalViews > 0 ? entry.views / totalViews : 0,
    }))
    .sort((a, b) => b.views - a.views || a.channelTitle.localeCompare(b.channelTitle))
    .slice(0, 5);

  return {
    sample,
    score,
    volume,
    competition,
    volumeInputs: { medianViewsPerDay: medianVpd, fullScale: VOLUME_FULL_SCALE },
    competitionInputs: { medianSubs, fullScale: SUBS_FULL_SCALE, bigSubs: BIG_CHANNEL_SUBS, bigShare },
    weights: { ...SCORE_WEIGHTS },
    medianViews: Math.round(median(videos.map((video) => video.views))),
    averageViews: Math.round(mean(videos.map((video) => video.views))),
    highestViews: videos.reduce((top, video) => Math.max(top, video.views), 0),
    averageSubs: subs.length ? Math.round(mean(subs)) : null,
    averageAgeDays: Math.round(mean(ages)),
    medianViewsPerHour: Math.round(median(hours)),
    totalViews,
    topChannels,
  };
}
