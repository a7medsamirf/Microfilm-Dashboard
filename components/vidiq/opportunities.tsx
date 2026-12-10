"use client";

import { useState } from "react";
import { Check, Copy, Crosshair } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { GradeRow } from "@/components/vidiq/grade";
import { ScorePill } from "@/components/vidiq/score";
import { AddToPipeline } from "@/components/vidiq/add-to-pipeline";
import { ApiErrorCard, SourceNote } from "@/components/vidiq/source";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { Opportunity } from "@/lib/opportunities";

export type OpportunitySource = "api" | "empty" | "none" | "error";

export function OpportunitiesBoard({
  rows,
  source,
  error,
  searches,
  videos,
}: {
  rows: Opportunity[];
  source: OpportunitySource;
  error: { code: string; message?: string; reason?: string } | null;
  /** How many niche searches produced this list. */
  searches: number;
  /** How many distinct videos they returned. */
  videos: number;
}) {
  const { t, lang } = usePrefs();

  return (
    <div className="space-y-4">
      <SectionHeading icon={Crosshair} title={t("opp.title")} subtitle={t("opp.subtitle")} />

      <SourceNote
        text={
          source === "api"
            ? t("opp.fromApi", { n: fmtNumber(searches, lang), v: fmtNumber(videos, lang) })
            : source === "empty"
              ? t("opp.fromEmpty")
              : source === "none"
                ? t("opp.fromNone")
                : t("opp.fromEmpty")
        }
      />

      {source === "none" ? <SetupCard /> : null}
      {source === "error" && error ? (
        <ApiErrorCard code={error.code} message={error.message} reason={error.reason} />
      ) : null}

      {source === "api" ? (
        <>
          <SourceNote text={t("opp.honest")} />
          <SourceNote text={t("opp.limit")} />
          <p className="text-muted-foreground text-[11px] font-semibold">{t("opp.count", { n: fmtNumber(rows.length, lang) })}</p>
          {rows.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-xs">{t("opp.empty")}</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {rows.map((row) => (
                <OpportunityCard key={row.key} row={row} />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function OpportunityCard({ row }: { row: Opportunity }) {
  const { t, lang } = usePrefs();
  return (
    <Card className="flex flex-col">
      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-extrabold leading-snug" dir="auto">
              {row.title}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-[11px] font-semibold" dir="ltr">
                {row.film}
              </span>
              {row.thin ? (
                <Badge variant="warning" className="text-[10px]">
                  {t("opp.thin")}
                </Badge>
              ) : null}
            </div>
          </div>
          <ScorePill value={row.score} label={t("opp.score")} />
        </div>

        <div className="space-y-1.5">
          <GradeRow label={t("opp.demand")} value={row.demand} />
          <GradeRow label={t("opp.competition")} value={row.competition} />
        </div>

        <p className="text-xs leading-relaxed">
          {t("opp.why", {
            v: fmtNumber(row.videos, lang),
            c: fmtNumber(row.channels, lang),
            d: fmtNumber(row.newestDays, lang),
            vpd: fmtCompact(row.medianViewsPerDay, lang),
          })}
        </p>

        <p className={row.strong > 0 ? "text-warning text-[11px] font-bold" : "text-success text-[11px] font-bold"}>
          {row.strong > 0 ? t("opp.strong", { n: fmtNumber(row.strong, lang) }) : t("opp.strongNone")}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2.5">
          <CopyTitle text={row.title} />
          <AddToPipeline query={row.title} demand={row.score} />
        </div>
      </CardContent>
    </Card>
  );
}

/** Copies the ready-made Arabic title, with the same short confirmation the keyword page uses. */
function CopyTitle({ text }: { text: string }) {
  const { t } = usePrefs();
  const [done, setDone] = useState(false);

  const copy = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {}
      document.body.removeChild(area);
    }
    setDone(true);
    window.setTimeout(() => setDone(false), 1800);
  };

  return (
    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => void copy()}>
      {done ? <Check className="text-success size-3" /> : <Copy className="size-3" />}
      {done ? t("opp.copied") : t("opp.copy")}
    </Button>
  );
}
