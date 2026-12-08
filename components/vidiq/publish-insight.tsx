"use client";

import { CalendarDays, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtNumber } from "@/lib/format";
import type { ActionsData, SlotRow } from "@/lib/analytics-extra";

const MAX_BARS = 4;

export function PublishInsight({ days = 28 }: { days?: number }) {
  const { lang } = usePrefs();
  const x = extraFor(lang);
  // Same route as the moves panel: the server caches the heavy read, so this costs one cached call.
  const { data, state, error, reload } = useStudioJson<ActionsData>("/api/studio/actions", days);
  const n = (v: number, digits = 0) => fmtNumber(v, lang, digits);

  const publish = data?.publish;
  const label = (row: SlotRow, kind: "day" | "hour") =>
    kind === "day" ? x.pubDays[row.key] ?? "—" : fill(x.pubHour, { h: n(row.key) });

  const bars = (rows: SlotRow[], kind: "day" | "hour") => {
    const top = rows.slice(0, MAX_BARS);
    const max = Math.max(...top.map((r) => r.avgViewsPerDay), 1);
    return (
      <ul className="space-y-1.5">
        {top.map((row) => (
          <li key={row.key} className="flex items-center gap-2 text-[11px]">
            <span className="w-16 shrink-0 truncate font-semibold">{label(row, kind)}</span>
            <span className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
              <span className="bg-brand block h-full rounded-full" style={{ width: `${(row.avgViewsPerDay / max) * 100}%` }} />
            </span>
            <span className="text-muted-foreground w-14 shrink-0 text-end tabular-nums">{n(row.avgViewsPerDay, 1)}</span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Card className="rise">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <CalendarDays className="text-brand size-4" />
          {x.pubTitle}
          {data?.mock ? (
            <Badge variant="outline" className="ms-1 text-[10px]">
              {x.mock}
            </Badge>
          ) : null}
        </CardTitle>
        <p className="text-muted-foreground text-[11px] sm:text-xs">{x.pubSub}</p>
      </CardHeader>
      <CardContent className="pt-0">
        {state !== "ready" || !data || !publish ? (
          <PanelNotice state={state} errorText={fill(x.pubError, { e: error })} onRetry={reload} />
        ) : !publish.bestDay || !publish.bestHour ? (
          <p className="text-muted-foreground px-1 py-6 text-xs">{x.pubEmpty}</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border p-3">
                <p className="text-muted-foreground flex items-center gap-1 text-[11px]">
                  <CalendarDays className="size-3.5" />
                  {x.pubBestDay}
                </p>
                <p className="mt-1 text-lg font-extrabold">{label(publish.bestDay, "day")}</p>
                <p className="text-muted-foreground text-[11px]">
                  {fill(x.pubAvgPerDay, { v: n(publish.bestDay.avgViewsPerDay, 1) })}
                </p>
                <div className="mt-2">{bars(publish.days, "day")}</div>
              </div>
              <div className="rounded-2xl border p-3">
                <p className="text-muted-foreground flex items-center gap-1 text-[11px]">
                  <Clock className="size-3.5" />
                  {x.pubBestHour}
                </p>
                <p className="mt-1 text-lg font-extrabold">{label(publish.bestHour, "hour")}</p>
                <p className="text-muted-foreground text-[11px]">
                  {fill(x.pubAvgPerDay, { v: n(publish.bestHour.avgViewsPerDay, 1) })}
                </p>
                <div className="mt-2">{bars(publish.hours, "hour")}</div>
              </div>
            </div>
            <p className="text-muted-foreground mt-3 text-[10px]">{fill(x.pubNote, { n: n(publish.videos) })}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
