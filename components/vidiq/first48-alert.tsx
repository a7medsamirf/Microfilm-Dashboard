"use client";

import { AlertTriangle, Clock, TrendingDown } from "lucide-react";
import { usePrefs } from "@/components/prefs";
import { VideoThumb } from "@/components/vidiq/score";
import { GradeBar } from "@/components/vidiq/grade";
import { fmtCompact, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { First48Report } from "@/lib/first48";

const first48Texts = {
  ar: {
    title: "أول ٤٨ ساعة",
    below: "تحت متوسط قناتك",
    on: "على المتوسط",
    above: "فوق المتوسط",
    line: "{views} مشاهدة/يوم مقابل {median} متوسط قناتك — يعني {pct}٪ من وتيرتك المعتادة",
    hours: "نزل من {n} ساعة",
    quiet: "مفيش فيديو جديد في آخر ٤٨ ساعة، أو كله ماشي على وتيرة القناة.",
    baseline: "المتوسط محسوب على {n} فيديو عدّوا الـ٤٨ ساعة.",
    ctrNote: "المقارنة بمعدل المشاهدات اليومية. نسبة الضغط مش داخلة هنا لأنها محتاجة تقرير الظهور في صفحة تحليلات القناة.",
    open: "افتح الفيديو",
    push: "لو الفيديو تحت المتوسط، ده الوقت المناسب تغيّر المصغرة أو العنوان بدل ما تسيبه أسبوع.",
  },
  en: {
    title: "First 48 hours",
    below: "Below your channel pace",
    on: "On pace",
    above: "Above pace",
    line: "{views} views/day against {median} for your channel — {pct}% of your usual pace",
    hours: "Up {n}h",
    quiet: "No new upload in the last 48 hours, or everything is on the channel's pace.",
    baseline: "The median is built from {n} videos past the 48-hour mark.",
    ctrNote: "Compared on views per day. CTR is not part of this: it needs the reach report on the channel analytics page.",
    open: "Open the video",
    push: "If it is below the pace, this is the moment to change the thumbnail or the title rather than leaving it a week.",
  },
} as const;

function fill(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

/**
 * The 48-hour strip on the home page: any fresh upload running under the channel's own
 * median views/day, with the number next to the colour.
 */
export function First48Alert({ report }: { report: First48Report }) {
  const { lang } = usePrefs();
  const text = first48Texts[lang];
  const below = report.rows.filter((row) => row.status === "below");

  return (
    <section
      className={cn(
        "rounded-2xl border p-4",
        below.length > 0 ? "border-danger/40 bg-danger/5" : "border-border/60 bg-card",
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-extrabold">
          {below.length > 0 ? <AlertTriangle className="text-danger size-4" /> : <Clock className="size-4" />}
          {text.title}
        </h2>
        <p className="text-muted-foreground text-[11px] font-semibold">
          {fill(text.baseline, { n: fmtNumber(report.baseline, lang) })}
        </p>
      </header>

      {report.rows.length === 0 ? (
        <p className="text-muted-foreground mt-2 text-[11px]">{text.quiet}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {report.rows.map((row) => (
            <li key={row.id} className="bg-card/70 rounded-xl border border-border/60 p-2.5">
              <div className="flex items-start gap-2.5">
                <a href={`https://www.youtube.com/watch?v=${row.id}`} target="_blank" rel="noreferrer" className="w-20 shrink-0">
                  <VideoThumb id={row.id} title={row.title} thumbnail={row.thumbnail} />
                </a>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-start justify-between gap-1.5">
                    <a
                      href={`https://www.youtube.com/watch?v=${row.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-brand text-xs font-extrabold leading-snug"
                      dir="auto"
                    >
                      {row.title}
                    </a>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                        row.status === "below"
                          ? "bg-danger/12 text-danger"
                          : row.status === "above"
                            ? "bg-success/12 text-success"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {row.status === "below" ? text.below : row.status === "above" ? text.above : text.on}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-[10px] font-semibold">
                    {fill(text.hours, { n: fmtNumber(row.hours, lang) })}
                    {row.isShort ? " · Shorts" : ""}
                  </p>
                  <GradeBar value={Math.min(100, row.ratio * 100)} />
                  <p className="text-[10px] font-semibold tabular-nums">
                    {fill(text.line, {
                      views: fmtNumber(row.viewsPerDay, lang),
                      median: fmtNumber(report.median, lang),
                      pct: Math.round(row.ratio * 100),
                    })}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {below.length > 0 ? (
        <p className="text-[11px] font-semibold text-danger/90">{text.push}</p>
      ) : null}
      <p className="text-muted-foreground mt-1.5 text-[10px] leading-relaxed">{text.ctrNote}</p>
    </section>
  );
}
