"use client";

import { Clapperboard, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtHours, fmtNumber } from "@/lib/format";
import type { SplitData, TypeRow } from "@/lib/analytics-extra";

function stamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ContentSplit({ days = 28 }: { days?: number }) {
  const { lang } = usePrefs();
  const x = extraFor(lang);
  const { data, state, error, reload } = useStudioJson<SplitData>("/api/studio/content-types", days);
  const n = (v: number, digits = 0) => fmtNumber(v, lang, digits);

  const shorts: TypeRow | undefined = data?.rows.find((r) => r.type === "SHORTS");
  const long: TypeRow | undefined =
    data?.rows.find((r) => r.type === "VIDEO_ON_DEMAND") ?? data?.rows.find((r) => r.type !== "SHORTS");
  const both = Boolean(shorts && long);

  const block = (row: TypeRow, label: string, Icon: typeof Zap) => (
    <div className="rounded-2xl border p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold">
        <Icon className="text-brand size-3.5" />
        {label}
      </p>
      <dl className="mt-2 space-y-1 text-[11px]">
        {[
          [x.splitViews, n(row.views)],
          [x.splitHours, fmtHours(row.hours, lang)],
          [x.splitAvgSec, stamp(row.avgViewSec)],
          [x.splitAvgPct, `${n(row.avgViewPct, 1)}%`],
          [x.splitSubs, `${row.subsGained - row.subsLost > 0 ? "+" : ""}${n(row.subsGained - row.subsLost)}`],
        ].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );

  return (
    <Card className="rise">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <Clapperboard className="text-brand size-4" />
          {x.splitTitle}
          {data?.mock ? (
            <Badge variant="outline" className="ms-1 text-[10px]">
              {x.mock}
            </Badge>
          ) : null}
        </CardTitle>
        <p className="text-muted-foreground text-[11px] sm:text-xs">{x.splitSub}</p>
      </CardHeader>
      <CardContent className="pt-0">
        {state !== "ready" || !data ? (
          <PanelNotice state={state} errorText={fill(x.splitError, { e: error })} onRetry={reload} />
        ) : data.rows.length === 0 ? (
          <p className="text-muted-foreground px-1 py-6 text-xs">{x.splitEmpty}</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {shorts ? block(shorts, x.splitShorts, Zap) : null}
              {long ? block(long, x.splitLong, Clapperboard) : null}
            </div>
            <p className="text-muted-foreground mt-3 text-[11px]">
              {both && shorts && long
                ? fill(x.splitVerdict, { s: n(shorts.avgViewPct, 1), l: n(long.avgViewPct, 1) })
                : fill(x.splitOnly, { type: shorts ? x.splitShorts : x.splitLong })}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
