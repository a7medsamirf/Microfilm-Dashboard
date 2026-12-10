"use client";

import { AlertTriangle, ClipboardCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { GradeChip } from "@/components/vidiq/grade";
import { VideoThumb } from "@/components/vidiq/score";
import { ApiErrorCard, SourceNote } from "@/components/vidiq/source";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { AuditRow, AuditSummary } from "@/lib/audit";
import type { Dict } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type AuditSource = "api" | "empty" | "none" | "error";

/** How many fixes the page puts in the "start here" list. */
const RANK_LIMIT = 8;

/**
 * The check keys come from lib/vidiq's scoreVideoSeo, and every one of them has a label
 * under seo.check.* — the same labels the SEO page prints for one video.
 */
function checkLabel(key: string): keyof Dict {
  return `seo.check.${key}` as keyof Dict;
}

export function AuditBoard({
  summary,
  source,
  error,
  channelTitle,
}: {
  summary: AuditSummary | null;
  source: AuditSource;
  error: { code: string; message?: string; reason?: string } | null;
  channelTitle: string;
}) {
  const { t, lang } = usePrefs();

  return (
    <div className="space-y-4">
      <SectionHeading icon={ClipboardCheck} title={t("meta.title")} subtitle={t("meta.subtitle")} />

      <SourceNote
        text={
          source === "api"
            ? `${channelTitle ? `${channelTitle} · ` : ""}${t("meta.fromApi", { n: fmtNumber(summary?.videos ?? 0, lang) })}`
            : source === "empty"
              ? t("meta.fromEmpty")
              : source === "none"
                ? t("meta.fromNone")
                : t("meta.fromEmpty")
        }
      />

      {source === "none" ? <SetupCard /> : null}
      {source === "error" && error ? (
        <ApiErrorCard code={error.code} message={error.message} reason={error.reason} />
      ) : null}

      {source === "api" && summary ? (
        <>
          <SummaryCard summary={summary} />
          <Ranked summary={summary} />
          <EveryVideo rows={summary.rows} />
        </>
      ) : null}
    </div>
  );
}

function SummaryCard({ summary }: { summary: AuditSummary }) {
  const { t, lang } = usePrefs();
  const tone = summary.average >= 67 ? "text-success" : summary.average >= 34 ? "text-warning" : "text-danger";
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-4">
          <span className={cn("text-4xl font-extrabold tabular-nums", tone)}>{summary.average}</span>
          <div className="flex-1 space-y-1">
            <p className="text-sm font-extrabold">{t("meta.average")}</p>
            <Progress value={summary.average} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-border/60 pt-3 text-center">
          <div>
            <p className="text-sm font-extrabold">{fmtNumber(summary.videos, lang)}</p>
            <p className="text-muted-foreground text-[11px]">{t("meta.videos")}</p>
          </div>
          <div>
            <p className={cn("text-sm font-extrabold", summary.under50 > 0 && "text-danger")}>
              {fmtNumber(summary.under50, lang)}
            </p>
            <p className="text-muted-foreground text-[11px]">{t("meta.under50")}</p>
          </div>
          <div>
            <p className={cn("text-sm font-extrabold", summary.clean > 0 && "text-success")}>
              {fmtNumber(summary.clean, lang)}
            </p>
            <p className="text-muted-foreground text-[11px]">{t("meta.clean")}</p>
          </div>
        </div>

        {summary.issues.length ? (
          <div className="space-y-1.5 border-t border-border/60 pt-3">
            <p className="text-muted-foreground text-[10px] font-bold">{t("meta.issues")}</p>
            {summary.issues.slice(0, 3).map((issue) => (
              <div key={issue.key} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold">{t(checkLabel(issue.key))}</span>
                <span className="text-muted-foreground text-[11px] tabular-nums">
                  {t("meta.issuesHint", {
                    n: fmtNumber(issue.count, lang),
                    t: fmtNumber(summary.videos, lang),
                    p: fmtNumber(Math.round(issue.share * 100), lang),
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Ranked({ summary }: { summary: AuditSummary }) {
  const { t } = usePrefs();
  const rows = summary.ranked.slice(0, RANK_LIMIT).filter((row) => row.failed.length > 0);
  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="p-5">
          <p className="flex items-center gap-2 text-sm font-extrabold">
            <Wrench className="text-brand size-4" /> {t("meta.rank")}
          </p>
          <p className="text-muted-foreground pt-1 text-xs">{t("meta.none")}</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-extrabold">
            <Wrench className="text-brand size-4" /> {t("meta.rank")}
          </p>
          <p className="text-muted-foreground pt-1 text-[11px] leading-relaxed">{t("meta.rankHint")}</p>
        </div>
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={row.id} className="flex items-start gap-2 border-t border-border/60 pt-2 first:border-t-0 first:pt-0">
              <span className="bg-brand/12 text-brand mt-1 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-extrabold">
                {index + 1}
              </span>
              <VideoThumb id={row.id} title={row.title} thumbnail={row.thumbnail} className="w-16 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <a
                  href={`https://www.youtube.com/watch?v=${row.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-brand block truncate text-[11px] font-bold sm:text-xs"
                  dir="auto"
                >
                  {row.title}
                </a>
                <RowNumbers row={row} />
                <div className="flex flex-wrap gap-1">
                  {row.failed.slice(0, 4).map((key) => (
                    <Badge key={key} variant="danger" className="text-[10px]">
                      {t(checkLabel(key))}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function EveryVideo({ rows }: { rows: AuditRow[] }) {
  const { t, lang } = usePrefs();
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <p className="text-sm font-extrabold">
          {t("meta.all")} · {fmtNumber(rows.length, lang)}
        </p>
        <div className="space-y-1">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-2 border-t border-border/50 py-1.5 first:border-t-0">
              <GradeChip value={row.score} />
              <a
                href={`https://www.youtube.com/watch?v=${row.id}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-brand min-w-0 flex-1 truncate text-[11px] font-semibold"
                dir="auto"
              >
                {row.title}
              </a>
              <span className="text-muted-foreground shrink-0 text-[10px] tabular-nums">
                {fmtCompact(row.views, lang)}
              </span>
              {row.failed.length ? (
                <span className="text-danger flex shrink-0 items-center gap-1 text-[10px] font-bold tabular-nums">
                  <AlertTriangle className="size-3" />
                  {fmtNumber(row.failed.length, lang)}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function RowNumbers({ row }: { row: AuditRow }) {
  const { t, lang } = usePrefs();
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] tabular-nums">
      <GradeChip value={row.score} />
      <span>
        {fmtCompact(row.views, lang)} {t("meta.views")}
      </span>
      <span>· {t("meta.days", { n: fmtNumber(row.ageDays, lang) })}</span>
      {row.isShort ? <span className="text-brand">· {t("meta.short")}</span> : null}
      <span>
        · {t("meta.priority")} {fmtNumber(row.impact, lang)}
      </span>
    </div>
  );
}
