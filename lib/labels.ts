import type { Lang } from "./i18n";

/** The sheet's "suggested format" column is a small closed set, so it can be shown in both languages. */
const FORMATS: Array<{ match: string[]; ar: string; en: string }> = [
  { match: ["شورت", "فيديو كامل"], ar: "شورت + فيديو كامل", en: "Short + full video" },
  { match: ["شورت", "فيديو"], ar: "شورت + فيديو", en: "Short + video" },
  { match: ["شورت", "سريع"], ar: "شورت سريع", en: "Quick short" },
  { match: ["سلسلة"], ar: "سلسلة أجزاء", en: "Series of parts" },
  { match: ["شورت", "يربط"], ar: "شورت مرتبط بالفيديو الكامل", en: "Short linked to the full video" },
  { match: ["فيديو كامل"], ar: "فيديو كامل", en: "Full video" },
  { match: ["شورت"], ar: "شورت", en: "Short" },
];

export function formatLabel(raw: string, lang: Lang): string {
  const value = raw.trim();
  if (!value) return "";
  const hit = FORMATS.find((entry) => entry.match.every((token) => value.includes(token)));
  return hit ? hit[lang] : value;
}
