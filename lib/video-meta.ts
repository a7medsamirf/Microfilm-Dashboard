/**
 * Pure helpers for the video metadata page: id parsing, duration math,
 * derived metrics, category names and the thumbnail ladder.
 * No network and no React, so the API route, the server page and the
 * client widget all share the same numbers.
 */

export type Lang2 = "ar" | "en";

/** Accepts a full YouTube link (watch / youtu.be / shorts / live / embed), or a bare id. */
export function parseVideoId(raw: string): string | null {
  const text = (raw || "").trim();
  if (!text) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/shorts\/([A-Za-z0-9_-]{11})/,
    /\/embed\/([A-Za-z0-9_-]{11})/,
    /\/live\/([A-Za-z0-9_-]{11})/,
    /\/v\/([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  // A bare id that is not the canonical 11 chars: let the API decide.
  if (/^[A-Za-z0-9_-]{4,64}$/.test(text)) return text;
  return null;
}

/** ISO-8601 duration (PT1H2M3S) to seconds. */
export function parseIsoDuration(iso: string | undefined | null): number {
  if (!iso) return 0;
  const m = iso.match(/P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (
    Number(m[1] ?? 0) * 86400 +
    Number(m[2] ?? 0) * 3600 +
    Number(m[3] ?? 0) * 60 +
    Number(m[4] ?? 0)
  );
}

/** Seconds to a clock-style duration: 3:07 or 1:02:03. */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "—";
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function ageInDays(iso: string | undefined | null, now = Date.now()): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, (now - t) / 86400_000);
}

export function extractHashtags(text: string | undefined | null): string[] {
  if (!text) return [];
  const found = text.match(/#[\p{L}\p{N}_]{2,}/gu) ?? [];
  return Array.from(new Set(found));
}

export interface Chapter {
  seconds: number;
  label: string;
  title: string;
}

/** Timestamped lines like "00:00 مقدمة" or "1:02:03 النهاية". */
export function extractChapters(description: string | undefined | null): Chapter[] {
  if (!description) return [];
  const out: Chapter[] = [];
  for (const line of description.split("\n")) {
    const m = line.trim().match(/^\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*(.*)$/);
    if (!m) continue;
    const parts = m[1].split(":").map(Number);
    const seconds =
      parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    out.push({ seconds, label: m[1], title: m[2].trim() });
  }
  return out;
}

export interface DerivedMetrics {
  ageDays: number;
  viewsPerDay: number | null;
  likeRate: number | null;
  commentRate: number | null;
  engagementRate: number | null;
  durationSec: number;
  isShort: boolean;
  tagCount: number;
  descriptionLength: number;
  hashtags: string[];
  chapters: Chapter[];
}

function num(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function derivedMetrics(video: any, now = Date.now()): DerivedMetrics {
  const sn = video?.snippet ?? {};
  const st = video?.statistics ?? {};
  const cd = video?.contentDetails ?? {};
  const views = num(st.viewCount);
  const likes = num(st.likeCount);
  const comments = num(st.commentCount);
  const age = ageInDays(sn.publishedAt, now);
  const durationSec = parseIsoDuration(cd.duration);
  const days = Math.max(age, 1 / 24);
  return {
    ageDays: age,
    viewsPerDay: views !== null ? views / days : null,
    likeRate: views && likes !== null ? likes / views : null,
    commentRate: views && comments !== null ? comments / views : null,
    engagementRate:
      views && (likes !== null || comments !== null) ? ((likes ?? 0) + (comments ?? 0)) / views : null,
    durationSec,
    isShort: durationSec > 0 && durationSec <= 61,
    tagCount: Array.isArray(sn.tags) ? sn.tags.length : 0,
    descriptionLength: typeof sn.description === "string" ? sn.description.length : 0,
    hashtags: extractHashtags(sn.description),
    chapters: extractChapters(sn.description),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const CATEGORIES: Record<string, { ar: string; en: string }> = {
  "1": { ar: "أفلام ورسوم متحركة", en: "Film & Animation" },
  "2": { ar: "سيارات ومركبات", en: "Autos & Vehicles" },
  "10": { ar: "موسيقى", en: "Music" },
  "15": { ar: "حيوانات أليفة", en: "Pets & Animals" },
  "17": { ar: "رياضة", en: "Sports" },
  "19": { ar: "سفر وفعاليات", en: "Travel & Events" },
  "20": { ar: "ألعاب", en: "Gaming" },
  "22": { ar: "أشخاص ومدونات", en: "People & Blogs" },
  "23": { ar: "كوميديا", en: "Comedy" },
  "24": { ar: "ترفيه", en: "Entertainment" },
  "25": { ar: "أخبار وسياسة", en: "News & Politics" },
  "26": { ar: "إرشادات وأسلوب حياة", en: "Howto & Style" },
  "27": { ar: "تعليم", en: "Education" },
  "28": { ar: "علوم وتقنية", en: "Science & Technology" },
  "29": { ar: "منظمات غير ربحية", en: "Nonprofits & Activism" },
  "30": { ar: "أفلام", en: "Movies" },
  "31": { ar: "أنيمي", en: "Anime/Animation" },
  "32": { ar: "أكشن ومغامرة", en: "Action/Adventure" },
  "33": { ar: "كلاسيكيات", en: "Classics" },
  "34": { ar: "كوميديا", en: "Comedy" },
  "35": { ar: "وثائقي", en: "Documentary" },
  "36": { ar: "دراما", en: "Drama" },
  "37": { ar: "عائلي", en: "Family" },
  "38": { ar: "أجنبي", en: "Foreign" },
  "39": { ar: "رعب", en: "Horror" },
  "40": { ar: "خيال علمي", en: "Sci-Fi/Fantasy" },
  "41": { ar: "إثارة", en: "Thriller" },
  "42": { ar: "شورتس", en: "Shorts" },
  "43": { ar: "برامج", en: "Shows" },
  "44": { ar: "إعلانات", en: "Trailers" },
};

export function categoryName(id: string | undefined | null, lang: Lang2): string {
  if (!id) return "—";
  const entry = CATEGORIES[String(id)];
  return entry ? entry[lang] : `#${id}`;
}

export interface ThumbRow {
  key: string;
  url: string;
  width: number | null;
  height: number | null;
  file: string;
}

const LADDER: Array<{ key: string; file: string; width: number; height: number }> = [
  { key: "maxres", file: "maxresdefault", width: 1280, height: 720 },
  { key: "standard", file: "sddefault", width: 640, height: 480 },
  { key: "high", file: "hqdefault", width: 480, height: 360 },
  { key: "medium", file: "mqdefault", width: 320, height: 180 },
  { key: "default", file: "default", width: 120, height: 90 },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Every thumbnail size YouTube serves for a video, API values first. */
export function thumbnailLadder(videoId: string, apiThumbs?: Record<string, any>): ThumbRow[] {
  const out: ThumbRow[] = [];
  const seen = new Set<string>();
  for (const step of LADDER) {
    const api = apiThumbs?.[step.key];
    const url: string = api?.url || `https://i.ytimg.com/vi/${videoId}/${step.file}.jpg`;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({
      key: step.key,
      url,
      width: num(api?.width) ?? step.width,
      height: num(api?.height) ?? step.height,
      file: step.file,
    });
  }
  return out;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Best still for the hero card: maxres, else the biggest the API returned. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export function bestThumbnail(videoId: string, apiThumbs?: Record<string, any>): string {
  return thumbnailLadder(videoId, apiThumbs)[0]?.url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** API enums rendered as real words instead of raw values like "processed". */
const ENUMS: Record<string, Record<string, { ar: string; en: string }>> = {
  privacyStatus: {
    public: { ar: "عام", en: "Public" },
    unlisted: { ar: "غير مدرج", en: "Unlisted" },
    private: { ar: "خاص", en: "Private" },
  },
  uploadStatus: {
    uploaded: { ar: "مرفوع", en: "Uploaded" },
    processed: { ar: "مكتمل", en: "Processed" },
    failed: { ar: "فشل", en: "Failed" },
    rejected: { ar: "مرفوض", en: "Rejected" },
    deleted: { ar: "محذوف", en: "Deleted" },
  },
  license: {
    youtube: { ar: "ترخيص يوتيوب القياسي", en: "Standard YouTube" },
    creativeCommon: { ar: "مشاع إبداعي", en: "Creative Commons" },
  },
  liveBroadcastContent: {
    none: { ar: "فيديو عادي", en: "Not live" },
    live: { ar: "بث مباشر", en: "Live" },
    upcoming: { ar: "بث قادم", en: "Upcoming" },
  },
  projection: {
    rectangular: { ar: "عادي", en: "Rectangular" },
    "360": { ar: "360 درجة", en: "360" },
  },
  dimension: {
    "2d": { ar: "2D", en: "2D" },
    "3d": { ar: "3D", en: "3D" },
  },
};

export function enumLabel(field: keyof typeof ENUMS, value: unknown, lang: Lang2): string {
  if (value === undefined || value === null || value === "") return "—";
  const entry = ENUMS[field]?.[String(value)];
  return entry ? entry[lang] : String(value);
}
