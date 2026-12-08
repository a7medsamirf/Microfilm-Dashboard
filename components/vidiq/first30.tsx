"use client";

import Link from "next/link";
import { Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtNumber, fmtShortDate } from "@/lib/format";
import type { First30Data } from "@/lib/analytics-extra";

const bar = (score: number) => (score < 40 ? "#ef4444" : score < 60 ? "#f59e0b" : "#22c55e");

function stamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function First30({ days = 28 }: { days?: number }) {
  const { lang } = usePrefs();
  const x = extraFor(lang);
  const { data, state, error, reload } = useStudioJson<First30Data>("/api/studio/first30", days);
  const n = (v: number, digits = 0) => fmtNumber(v, lang, digits);

  return (
    <Card className="rise">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <Timer className="text-brand size-4" />
          {x.f30Title}
          {data?.mock ? (
            <Badge variant="outline" className="ms-1 text-[10px]">
              {x.mock}
            </Badge>
          ) : null}
        </CardTitle>
        <p className="text-muted-foreground text-[11px] sm:text-xs">{x.f30Sub}</p>
      </CardHeader>
      <CardContent className="pt-0">
        {state !== "ready" || !data ? (
          <PanelNotice state={state} errorText={fill(x.f30Error, { e: error })} onRetry={reload} />
        ) : data.rows.length === 0 ? (
          <p className="text-muted-foreground px-1 py-6 text-xs">{x.f30Empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[190px]">{x.f30ColVideo}</TableHead>
                  <TableHead className="min-w-[150px]">{x.f30ColScore}</TableHead>
                  <TableHead className="whitespace-nowrap">{x.f30ColDrop}</TableHead>
                  <TableHead className="whitespace-nowrap">{x.f30ColAvg}</TableHead>
                  <TableHead className="whitespace-nowrap">{x.f30ColViews}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.videoId}>
                    <TableCell>
                      <Link href={`/outliers/${row.videoId}`} className="hover:text-brand font-semibold" dir="auto">
                        {row.title}
                      </Link>
                      <p className="text-muted-foreground text-[10px]">{fmtShortDate(row.publishedAt, lang)}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="bg-muted h-2 w-20 overflow-hidden rounded-full">
                          <div className="h-full rounded-full" style={{ width: `${row.score}%`, backgroundColor: bar(row.score) }} />
                        </div>
                        <span className="text-xs font-bold tabular-nums">{n(row.score, 1)}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {row.dropPoints > 0 ? (
                        <span className="text-warning font-semibold">
                          −{n(row.dropPoints, 1)} · {fill(x.f30DropAt, { t: stamp(row.dropSec) })}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{n(row.avgPct, 1)}%</TableCell>
                    <TableCell className="text-xs tabular-nums">{n(row.views)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-muted-foreground mt-2 text-[10px]">{x.f30Note}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
