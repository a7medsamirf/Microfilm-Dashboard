/**
 * Everything the public YouTube Data API v3 says about one video.
 *
 * One videos.list call with every part the key can read, plus one
 * channels.list call for the owner channel. The raw items are passed
 * through untouched so the page can show the API's own JSON.
 *
 *   YOUTUBE_API_KEY  required for live lookups
 *   YOUTUBE_MOCK=1   serve the sample video, no network calls
 */

import { ytConfigured, ytMocked } from "./youtube";
import * as mock from "./youtube-mock";

const API = "https://www.googleapis.com/youtube/v3";
const KEY = (process.env.YOUTUBE_API_KEY || "").trim();
const REVALIDATE = 3600;

const VIDEO_PARTS = [
  "snippet",
  "contentDetails",
  "statistics",
  "status",
  "topicDetails",
  "localizations",
  "recordingDetails",
  "liveStreamingDetails",
  "player",
].join(",");

const CORE_VIDEO_PARTS = ["snippet", "contentDetails", "statistics", "status", "topicDetails"].join(",");

const CHANNEL_PARTS = ["snippet", "statistics", "contentDetails", "brandingSettings", "topicDetails", "status"].join(",");
const CORE_CHANNEL_PARTS = ["snippet", "statistics", "contentDetails"].join(",");

export type MetadataError = "bad_id" | "not_found" | "api_error" | null;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface VideoMetadataPayload {
  configured: boolean;
  mocked: boolean;
  found: boolean;
  requestedId: string | null;
  error: MetadataError;
  video: any | null;
  channel: any | null;
  fetchedAt: string;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* eslint-disable @typescript-eslint/no-explicit-any */
async function call(path: string, params: Record<string, string>): Promise<any | null> {
  if (!KEY) return null;
  const qs = new URLSearchParams({ key: KEY, ...params });
  try {
    const res = await fetch(`${API}/${path}?${qs.toString()}`, {
      headers: { accept: "application/json" },
      next: { revalidate: REVALIDATE, tags: ["youtube"] },
    });
    if (!res.ok) return null;
    return (await res.json()) as any;
  } catch {
    return null;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function getVideoMetadata(id: string | null): Promise<VideoMetadataPayload> {
  const base: VideoMetadataPayload = {
    configured: ytConfigured(),
    mocked: ytMocked(),
    found: false,
    requestedId: id,
    error: null,
    video: null,
    channel: null,
    fetchedAt: new Date().toISOString(),
  };

  if (!id) return { ...base, error: "bad_id" };
  if (!ytConfigured()) return { ...base, error: null };

  if (ytMocked()) {
    const sample = mock.metadataSample(id);
    return { ...base, found: true, video: sample.video, channel: sample.channel };
  }

  // The owner-only parts (player, recordingDetails, localizations) are simply
  // left out for other people's videos, but if a key is ever refused them the
  // whole call fails, so fall back to the parts every key can read.
  const data =
    (await call("videos", { part: VIDEO_PARTS, id, maxResults: "1" })) ??
    (await call("videos", { part: CORE_VIDEO_PARTS, id, maxResults: "1" }));
  if (!data) return { ...base, error: "api_error" };
  const video = data.items?.[0] ?? null;
  if (!video) return { ...base, error: "not_found" };

  const channelId: string = video.snippet?.channelId ?? "";
  let channel = null;
  if (channelId) {
    const chan =
      (await call("channels", { part: CHANNEL_PARTS, id: channelId, maxResults: "1" })) ??
      (await call("channels", { part: CORE_CHANNEL_PARTS, id: channelId, maxResults: "1" }));
    channel = chan?.items?.[0] ?? null;
  }

  return { ...base, found: true, video, channel };
}
