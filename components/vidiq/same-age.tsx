"use client";

import Link from "next/link";
import { Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtNumber, type Lang } from "@/lib/format";
import { SAME_AGE_DAYS, type AgeCell, type SameAgeTable } from "@/lib/same-age";

const mmss = (sec: number | null) => {
  if (sec === null) return null;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

/**
 * One day of one video.
 *
 * Stacked instead of one column per metric: four metrics × three ages is thirteen columns,
 * which pushed the third day off the side of the card on a normal screen, and the third day
 * is the one a three-day-old upload needs. Here the day keeps its column and the numbers
 * sit on two lines: views, then CTR · average view · share watched.
 */
function DayCell({
  cell,
  lang,
  tooYoung,
  notYet,
}: {
  cell: AgeCell;
  lang: Lang;
  tooYoung: string;
  notYet: string;
}) {
  if (cell.state !== "ok") {
    return (
      <span className="text-muted-foreground/60 text-[10px]" title={cell.state === "too_young" ? tooYoung : notYet}>
        {cell.state === "too_young" ? tooYoung : notYet}
      </span>
    );
  }
  const stamp = mmss(cell.avgViewSec);
  return (
    <div className="flex flex-col items-center gap-0.5 leading-tight">
      <span className="text-sm font-bold tabular-nums">{fmtNumber(cell.views, lang)}</span>
      {/*
        A flex row with dir="ltr", so the three numbers sit in the same order in both
        languages. Plain inline text was reordered by the surrounding RTL paragraph, which
        put CTR last in Arabic and first in English; flex items are placed in DOM order and
        do not move. The legend under the table lists the same order.
      */}
      <span className="flex flex-row items-center justify-center gap-1 text-[10px] whitespace-nowrap" dir="ltr">
        {cell.ctr === null ? (
          <span className="text-muted-foreground/60">—</span>
        ) : (
          <span className="text-foreground/80 font-semibold tabular-nums">{fmtNumber(cell.ctr, lang, 1)}%</span>
        )}
        <span className="text-muted-foreground/60">·</span>
        <span className="text-muted-foreground tabular-nums">{stamp ?? "—"}</span>
        <span className="text-muted-foreground/60">·</span>
        <span className="text-muted-foreground tabular-nums">
          {cell.avgViewPct === null ? "—" : `${fmtNumber(cell.avgViewPct, lang, 1)}%`}
        </span>
      </span>
    </div>
  );
}

export function SameAge({ limit = 6 }: { limit?: number }) {
  const { lang } = usePrefs();
  const x = extraFor(lang);
  const { data, state, error, reload } = useStudioJson<SameAgeTable>("/api/studio/same-age", limit);

  const dayLabels: Record<number, string> = { 1: x.saDay1, 2: x.saDay2, 3: x.saDay3 };

  return (
    <Card className="rise">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <Layers className="text-brand size-4" />
          {x.saTitle}
          {data?.mock ? (
            <Badge variant="outline" className="ms-1 text-[10px]">
              {x.mock}
            </Badge>
          ) : null}
        </CardTitle>
        <p className="text-muted-foreground text-[11px] sm:text-xs">{x.saSub}</p>
      </CardHeader>
      <CardContent className="pt-0">
        {state !== "ready" || !data ? (
          <PanelNotice state={state} errorText={fill(x.saError, { e: error })} onRetry={reload} />
        ) : data.rows.length === 0 ? (
          <p className="text-muted-foreground px-1 py-6 text-xs">{x.saEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[150px]">{x.saColVideo}</TableHead>
                  {SAME_AGE_DAYS.map((age) => (
                    <TableHead key={age} className="text-center text-[11px] font-bold whitespace-nowrap">
                      {dayLabels[age]}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.videoId}>
                    <TableCell className="align-top">
                      <Link href={`/outliers/${row.videoId}`} className="hover:text-brand font-semibold" dir="auto">
                        {row.title}
                      </Link>
                      <p className="text-muted-foreground mt-0.5 text-[10px]">
                        {fill(x.saPublished, { t: row.publishedLocal })} · {fill(x.saHoursOld, { h: row.hoursSince })}
                      </p>
                    </TableCell>
                    {SAME_AGE_DAYS.map((age) => (
                      <TableCell key={`${row.videoId}-${age}`} className="text-center align-top">
                        <DayCell
                          cell={row.cells[age]}
                          lang={lang}
                          tooYoung={x.saTooYoung}
                          notYet={x.saNotYet}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="text-muted-foreground mt-2 space-y-1 text-[10px]">
              <p>{x.saCellLegend}</p>
              <p>{x.saNote}</p>
              {data.ctrComplete ? null : <p>{x.saNoCtr}</p>}
              {data.mock ? <p>{x.saMockNote}</p> : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
