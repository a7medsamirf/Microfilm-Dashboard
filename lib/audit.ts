/**
 * The channel-wide metadata audit.
 *
 * The SEO page scores one video at a time; this runs the same checks (lib/vidiq's
 * scoreVideoSeo) over every upload we can read in one pass, so the whole channel is on
 * one screen and the fixes are ranked instead of listed.
 *
 * Priority = (100 - score) x how much traffic the video already has. A weak description
 * on a video with 40k views costs more than the same gap on a video with 300.
 *
 * Pure functions only.
 */

import { ageDays, scoreVideoSeo, videoToSeoInput } from "./vidiq";
import type { YtVideo } from "./youtube";

export interface AuditRow {
  id: string;
  title: string;
  thumbnail: string;
  views: number;
  publishedAt: string;
  ageDays: number;
  score: number;
  /** Check keys this video fails, heaviest first. */
  failed: string[];
  /** (100 - score) x log10(1 + views): the fix order. */
  impact: number;
  isShort: boolean;
}

export interface AuditIssue {
  key: string;
  count: number;
  share: number;
}

export interface AuditSummary {
  videos: number;
  /** Mean score across every video read, rounded. */
  average: number;
  under50: number;
  clean: number;
  /** Which checks fail most across the channel, most common first. */
  issues: AuditIssue[];
  /** Every video, newest first, as read. */
  rows: AuditRow[];
  /** The same rows ordered by what to fix first. */
  ranked: AuditRow[];
}

export function auditChannel(videos: YtVideo[], now = Date.now()): AuditSummary {
  const rows: AuditRow[] = videos.map((video) => {
    const seo = scoreVideoSeo(videoToSeoInput(video));
    const failed = seo.checks
      .filter((check) => !check.passed)
      .sort((a, b) => b.weight - a.weight)
      .map((check) => check.key);
    return {
      id: video.id,
      title: video.title,
      thumbnail: video.thumbnail,
      views: video.views,
      publishedAt: video.publishedAt,
      ageDays: Math.round(ageDays(video.publishedAt, now)),
      score: seo.score,
      failed,
      impact: Math.round((100 - seo.score) * Math.log10(1 + Math.max(0, video.views))),
      isShort: video.durationSec > 0 && video.durationSec <= 180,
    };
  });

  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const key of row.failed) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const issues = [...counts.entries()]
    .map(([key, count]) => ({ key, count, share: rows.length ? count / rows.length : 0 }))
    .sort((a, b) => b.count - a.count);

  return {
    videos: rows.length,
    average: rows.length ? Math.round(rows.reduce((sum, row) => sum + row.score, 0) / rows.length) : 0,
    under50: rows.filter((row) => row.score < 50).length,
    clean: rows.filter((row) => row.failed.length === 0).length,
    issues,
    rows,
    ranked: [...rows].sort((a, b) => b.impact - a.impact || a.score - b.score),
  };
}
