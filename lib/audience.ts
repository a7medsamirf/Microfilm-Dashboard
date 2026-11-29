import { parseCsv, norm, num } from "./parse";
import { REVALIDATE_SECONDS, SHEET_ID } from "./config";

export type AudienceKind = "country" | "age" | "gender" | "device" | "viewer";
export interface AudienceRow { kind: AudienceKind; label: string; share: number }
export interface AudienceData {
  rows: AudienceRow[];
  source: "sheet" | "baseline" | "api";
  asOf: string;
}

/**
 * Baseline from YouTube Studio (last 28 days, snapshot 28 Nov 2026).
 * Used until a tab named "الجمهور" exists in the sheet. Tab columns:
 * النوع | البند | النسبة   (النوع = دولة / عمر / جنس / جهاز / مشاهد)
 */
export const AUDIENCE_BASELINE: AudienceData = {
  source: "baseline",
  asOf: "2026-11-28",
  rows: [
    { kind: "country", label: "مصر", share: 0.275 },
    { kind: "country", label: "الجزائر", share: 0.179 },
    { kind: "country", label: "العراق", share: 0.102 },
    { kind: "country", label: "المغرب", share: 0.077 },
    { kind: "country", label: "سوريا", share: 0.022 },
    { kind: "age", label: "25-34", share: 0.65 },
    { kind: "age", label: "35-44", share: 0.21 },
    { kind: "age", label: "18-24", share: 0.10 },
    { kind: "gender", label: "ذكور", share: 0.763 },
    { kind: "device", label: "موبايل", share: 0.777 },
    { kind: "viewer", label: "مشاهدين جدد", share: 0.964 },
  ],
};

const KINDS: Array<[AudienceKind, string]> = [
  ["country", "دولة"], ["age", "عمر"], ["gender", "جنس"], ["device", "جهاز"], ["viewer", "مشاهد"],
];

export async function getAudience(): Promise<AudienceData> {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent("الجمهور")}&headers=0`;
    const res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS, tags: ["sheet"] } });
    if (!res.ok) return AUDIENCE_BASELINE;
    const text = await res.text();
    if (text.slice(0, 300).toLowerCase().includes("<html")) return AUDIENCE_BASELINE;
    const rows: AudienceRow[] = [];
    for (const r of parseCsv(text)) {
      const k = KINDS.find(([, w]) => norm(r[0]).startsWith(norm(w)));
      let share = num(r[2]);
      if (!k || share === null || !r[1]?.trim()) continue;
      if (share > 1) share /= 100;
      rows.push({ kind: k[0], label: r[1].trim(), share });
    }
    if (rows.length < 3) return AUDIENCE_BASELINE;
    return { rows, source: "sheet", asOf: new Date().toISOString().slice(0, 10) };
  } catch {
    return AUDIENCE_BASELINE;
  }
}
