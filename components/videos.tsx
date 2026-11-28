"use client";

import { useMemo } from "react";
import { PlayCircle, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, DoughnutChart } from "@/components/charts/chart";
import { fmtNumber, fmtPercent } from "@/lib/format";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/parse";

const SHORTS_COLOR = "#6366f1";
const LONG_COLOR = "#f59e0b";

export function Videos({
  data,
  lang,
  t,
  dark,
  rtl,
}: {
  data: DashboardData;
  lang: Lang;
  t: Translate;
  dark: boolean;
  rtl: boolean;
}) {
  const shortsViews =
    data.metrics.shortsViews ??
    data.videos.filter((video) => video.kind === "short").reduce((sum, video) => sum + (video.views ?? 0), 0);
  const longViews =
    data.metrics.longViews ??
    data.videos.filter((video) => video.kind === "long").reduce((sum, video) => sum + (video.views ?? 0), 0);
  const total = shortsViews + longViews || 1;
  const maxViews = Math.max(...data.videos.map((video) => video.views ?? 0), 1);

  const formatValue = useMemo(() => (value: number) => fmtNumber(value, lang), [lang]);

  const top = useMemo(
    () =>
      [...data.videos]
        .filter((video) => (video.views ?? 0) > 0)
        .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
        .slice(0, 6),
    [data.videos],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <Card className="rise">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5">
            <PlayCircle className="text-brand size-4" />
            {t("videos.split")}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="relative mx-auto max-w-[220px]">
            <DoughnutChart
              labels={[t("videos.shorts"), t("videos.long")]}
              values={[shortsViews, longViews]}
              colors={[SHORTS_COLOR, LONG_COLOR]}
              dark={dark}
              height={190}
              formatValue={formatValue}
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="num text-lg font-extrabold">{fmtNumber(total, lang)}</span>
              <span className="text-muted-foreground text-[10px]">{t("videos.views")}</span>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {[
              { label: t("videos.shorts"), value: shortsViews, color: SHORTS_COLOR },
              { label: t("videos.long"), value: longViews, color: LONG_COLOR },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="size-2 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.label}
                </span>
                <span className="num text-muted-foreground">
                  <b className="text-foreground">{fmtNumber(row.value, lang)}</b> · {fmtPercent(row.value / total, lang)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rise" style={{ animationDelay: "80ms" }}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5">
            <TrendingUp className="text-accent size-4" />
            {t("videos.top")}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {top.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-xs">{t("videos.empty")}</p>
          ) : (
            <BarChart
              labels={top.map((video) => (video.title.length > 18 ? `${video.title.slice(0, 17)}…` : video.title))}
              values={top.map((video) => video.views ?? 0)}
              color={SHORTS_COLOR}
              dark={dark}
              rtl={rtl}
              height={260}
              formatValue={formatValue}
            />
          )}
        </CardContent>
      </Card>

      <Card className="rise lg:col-span-2" style={{ animationDelay: "120ms" }}>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="ps-5">{t("videos.video")}</TableHead>
                <TableHead>{t("videos.type")}</TableHead>
                <TableHead className="text-end">{t("videos.views")}</TableHead>
                <TableHead className="hidden pe-5 sm:table-cell">{t("videos.note")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.videos.map((video, index) => (
                <TableRow key={`${video.title}-${index}`}>
                  <TableCell className="ps-5 text-xs font-semibold" dir="auto">
                    {video.title}
                  </TableCell>
                  <TableCell>
                    <Badge variant={video.kind === "short" ? "default" : "secondary"}>
                      {video.kind === "short" ? t("videos.short") : video.kind === "long" ? t("videos.longOne") : "—"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="flex items-center justify-end gap-2">
                      <span className="bg-muted hidden h-1.5 w-16 overflow-hidden rounded-full sm:block">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.max(4, ((video.views ?? 0) / maxViews) * 100)}%`,
                            backgroundColor: video.kind === "short" ? SHORTS_COLOR : LONG_COLOR,
                          }}
                        />
                      </span>
                      <span className="num text-xs font-semibold">{fmtNumber(video.views, lang)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden max-w-[18rem] pe-5 text-[11px] sm:table-cell" dir="auto">
                    {video.note || "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
