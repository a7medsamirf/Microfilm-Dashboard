"use client";

import Link from "next/link";
import { Fragment } from "react";
import { Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtNumber, fmtShortDate, type Lang } from "@/lib/format";
import { SAME_AGE_DAYS, type AgeCell, type Reading, type SameAgeTable } from "@/lib/same-age";

const mmss = (sec: number | null) => {
  if (sec === null) return null;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

/** 28.04 -> "28%", 3.4 -> "3.4%": one decimal only when it says something. */
const percent = (value: number | null): string => {
  if (value === null) return "—";
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
};

/**
 * One day of one video.
 *
 * Stacked instead of one column per metric: four metrics × three ages is thirteen columns,
 * which pushed the third day off the side of the card on a normal screen, and the third day
 * is the one a three-day-old upload needs. Here the day keeps its column, the views number
 * is the one the eye lands on, and the three smaller numbers below it each carry their own
 * label, so no number has to be identified by its position or by a legend at the bottom.
 */
function DayCell({
  cell,
  lang,
  tooYoung,
  notYet,
  labels,
}: {
  cell: AgeCell;
  lang: Lang;
  tooYoung: string;
  notYet: string;
  labels: { ctr: string; avd: string; pct: string; ctrMissing: string };
}) {
  if (cell.state !== "ok") {
    return (
      <span className="text-muted-foreground/60 text-[10px]" title={cell.state === "too_young" ? tooYoung : notYet}>
        {cell.state === "too_young" ? tooYoung : notYet}
      </span>
    );
  }
  const stamp = mmss(cell.avgViewSec);
  const tone = "text-muted-foreground text-[10px] font-medium";
  return (
    <div className="flex flex-col items-center gap-1 leading-tight">
      {/* The one number that needs no label: big, dark, alone on its line. */}
      <span className="text-foreground text-base font-extrabold tabular-nums">{fmtNumber(cell.views, lang)}</span>
      {/*
        Flex, with the direction set by the language, so the three labelled items never
        reorder themselves and never wrap: an item that wrapped would put its label on one
        line and its number on the next, which is the confusion this line exists to fix.
      */}
      <span
        className="flex flex-row flex-nowrap items-center justify-center gap-2 whitespace-nowrap"
        dir={lang === "ar" ? "rtl" : "ltr"}
      >
        <span title={cell.ctr === null ? labels.ctrMissing : undefined}>
          <span className={tone}>{labels.ctr} </span>
          <span className="text-foreground/80 text-[11px] font-semibold tabular-nums">{percent(cell.ctr)}</span>
        </span>
        <span>
          <span className={tone}>{labels.avd} </span>
          <span className="text-foreground/70 text-[11px] tabular-nums">{stamp ?? "—"}</span>
        </span>
        <span>
          <span className={tone}>{labels.pct} </span>
          <span className="text-foreground/70 text-[11px] tabular-nums">{percent(cell.avgViewPct)}</span>
        </span>
      </span>
    </div>
  );
}

/** The colour of a reading. Two that share a colour still say different things. */
const readingTone: Record<Reading["kind"], string> = {
  distribution: "text-warning",
  packaging: "text-warning",
  retention: "text-warning",
  below: "text-warning",
  weak: "text-destructive",
  fine: "text-success",
  too_early: "text-muted-foreground",
  not_enough: "text-muted-foreground",
};

/**
 * The sentence for one reading.
 *
 * Which words are allowed depends on what the reading was made from: a title verdict needs
 * the click rate, so when it is missing the line talks about views and share watched and
 * stops there.
 */
function readingText(reading: Reading, x: ReturnType<typeof extraFor>): string {
  if (reading.kind === "too_early") return x.saReadEarly;
  if (reading.kind === "not_enough") return x.saReadEnough;
  if (reading.basis === "views") {
    return reading.kind === "below" ? x.saReadBelow : x.saReadFineViews;
  }
  if (reading.basis === "noCtr") {
    if (reading.kind === "distribution") return x.saReadDistributionNoCtr;
    if (reading.kind === "retention") return x.saReadRetention;
    if (reading.kind === "weak") return x.saReadWeakNoCtr;
    return x.saReadFineNoCtr;
  }
  if (reading.kind === "distribution") return x.saReadDistribution;
  if (reading.kind === "packaging") return x.saReadPackaging;
  if (reading.kind === "weak") return x.saReadWeak;
  return x.saReadFine;
}

/** One short line under each row: what the numbers above it mean. */
function ReadingLine({ reading, x }: { reading: Reading; x: ReturnType<typeof extraFor> }) {
  const text = readingText(reading, x);

  return (
    <span className={`flex items-start gap-1.5 text-[11px] leading-snug ${readingTone[reading.kind]}`}>
      <span className="mt-1 size-1.5 shrink-0 rounded-full bg-current" />
      <span>
        {reading.age === null ? null : (
          <span className="text-muted-foreground">{fill(x.saReadDay, { d: reading.age })} — </span>
        )}
        <span className={reading.kind === "too_early" || reading.kind === "not_enough" ? "" : "text-foreground/85"}>
          {text}
        </span>
      </span>
    </span>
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
                  <TableHead className="min-w-[118px]">{x.saColVideo}</TableHead>
                  {SAME_AGE_DAYS.map((age) => (
                    <TableHead key={age} className="text-center text-[11px] font-bold whitespace-nowrap">
                      {dayLabels[age]}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <Fragment key={row.videoId}>
                    <TableRow>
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
                            labels={{ ctr: x.saColCtr, avd: x.saColAvd, pct: x.saColPct, ctrMissing: x.saCtrMissing }}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                    {/* The reading of the row, on its own line so it can be read as a sentence. */}
                    <TableRow className="border-0 hover:bg-transparent">
                      <TableCell colSpan={1 + SAME_AGE_DAYS.length} className="pt-0 pb-2.5">
                        <ReadingLine reading={row.reading} x={x} />
                      </TableCell>
                    </TableRow>
                  </Fragment>
                ))}
              </TableBody>
            </Table>
            <div className="text-muted-foreground mt-2 space-y-1 text-[10px]">
              <p>{x.saCellLegend}</p>
              <p>{x.saReadLegend}</p>
              <p>{x.saNote}</p>
              {data.ctrComplete ? null : (
                <p>
                  {data.reach?.from && data.reach?.to
                    ? fill(x.saReachWindow, {
                        from: fmtShortDate(data.reach.from, lang),
                        to: fmtShortDate(data.reach.to, lang),
                      })
                    : x.saReachNone}
                </p>
              )}
              {data.mock ? <p>{x.saMockNote}</p> : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
