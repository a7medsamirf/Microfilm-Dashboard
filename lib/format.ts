export type Lang = "ar" | "en";

const locale = (lang: Lang) => (lang === "ar" ? "ar-EG-u-nu-latn" : "en-US");

export function fmtNumber(value: number | null | undefined, lang: Lang, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function fmtCompact(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (Math.abs(value) < 1000) return fmtNumber(value, lang);
  return new Intl.NumberFormat(locale(lang), {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function fmtPercent(ratio: number | null | undefined, lang: Lang): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return "—";
  const pct = ratio * 100;
  if (pct >= 100) return `${fmtNumber(Math.round(pct), lang)}%`;
  const rounded = Number(pct.toFixed(1));
  return `${fmtNumber(rounded, lang, Number.isInteger(rounded) ? 0 : 1)}%`;
}

export function fmtHours(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return fmtNumber(value, lang, Number.isInteger(value) ? 0 : 1);
}

export function fmtMultiplier(ratio: number | null | undefined, lang: Lang): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return "—";
  const value = ratio >= 10 ? Math.round(ratio) : Number(ratio.toFixed(1));
  return `×${fmtNumber(value, lang, Number.isInteger(value) ? 0 : 1)}`;
}

export function fmtDelta(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${fmtNumber(Math.abs(value), lang, Number.isInteger(value) ? 0 : 1)}`;
}

/**
 * Sheet timestamps are Cairo wall-clock strings ("2026-11-28 09:14").
 * They are rebuilt as UTC parts so server and browser always render the same text.
 */
function parts(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = value
    .replace("T", " ")
    .match(/^(\d{4})-(\d{2})-(\d{2})(?:[ ](\d{1,2}):(\d{2}))?/);
  if (!match) return null;
  const [, y, mo, d, h = "0", mi = "0"] = match;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fmtDate(value: string | null | undefined, lang: Lang): string {
  const date = parts(value);
  if (!date) return value ?? "—";
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function fmtShortDate(value: string | null | undefined, lang: Lang): string {
  const date = parts(value);
  if (!date) return value ?? "—";
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function fmtTime(value: string | null | undefined, lang: Lang): string {
  const date = parts(value);
  if (!date) return value ?? "—";
  return new Intl.DateTimeFormat(locale(lang), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}
