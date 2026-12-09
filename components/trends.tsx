"use client";

import { useMemo } from "react";
import { Table2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LineChart as LineChartCanvas } from "@/components/charts/chart";
import { fmtDelta, fmtHours, fmtNumber, fmtShortDate } from "@/lib/format";
import { series } from "@/lib/derive";
import type { Dict, Lang, Translate } from "@/lib/i18n";
import type { DashboardData, LogRow } from "@/lib/types";

type MetricKey = keyof Omit<LogRow, "date" | "dateISO">;

const METRICS = [
  { key: "subscribers", label: "trends.subs", color: "#10b981" },
  { key: "views28", label: "trends.views", color: "#6366f1" },
  { key: "hoursLong28", label: "trends.hours", color: "#8b5cf6" },
  { key: "views48", label: "trends.v48", color: "#f59e0b" },
] as const satisfies ReadonlyArray<{ key: MetricKey; label: keyof Dict; color: string }>;

type ChartMetricKey = (typeof METRICS)[number]["key"];

export function Trends({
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
  const log = data.log;
  const labels = useMemo(() => log.map((row) => fmtShortDate(row.date, lang)), [log, lang]);
  const tickFor = useMemo<Record<ChartMetricKey, (value: number) => string>>(() => {
    const make = (key: MetricKey) => {
      const numbers = log
        .map((row) => row[key])
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      const span = numbers.length ? Math.max(...numbers) - Math.min(...numbers) : 0;
      const digits = span >= 100 ? 0 : span >= 10 ? 1 : 2;
      return (value: number) => fmtNumber(value, lang, digits);
    };
    return {
      subscribers: make("subscribers"),
      views28: make("views28"),
      hoursLong28: make("hoursLong28"),
      views48: make("views48"),
    };
  }, [log, lang]);

  const formatFor = useMemo<Record<ChartMetricKey, (value: number) => string>>(
    () => ({
      subscribers: (value: number) => fmtNumber(value, lang),
      views28: (value: number) => fmtNumber(value, lang),
      hoursLong28: (value: number) => fmtHours(value, lang),
      views48: (value: number) => fmtNumber(value, lang),
    }),
    [lang],
  );

  return (
    <Card className="rise">
      <CardContent className="p-5">
        {log.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-xs">{t("trends.empty")}</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Badge variant="secondary" className="num">
                {fmtNumber(log.length, lang)} {t("trends.entries")}
              </Badge>
              <span className="text-muted-foreground text-[11px]">{t("trends.subtitle")}</span>
            </div>
            <Tabs defaultValue="subscribers" dir={rtl ? "rtl" : "ltr"}>
              <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
                {METRICS.map((metric) => (
                  <TabsTrigger
                    key={metric.key}
                    value={metric.key}
                    className="border-border data-[state=active]:border-brand/40 data-[state=active]:bg-brand/10 data-[state=active]:text-brand border px-3 py-1.5"
                  >
                    <span className="me-1.5 inline-block size-1.5 rounded-full" style={{ backgroundColor: metric.color }} />
                    {t(metric.label)}
                  </TabsTrigger>
                ))}
              </TabsList>

              {METRICS.map((metric) => (
                <TabsContent key={metric.key} value={metric.key} className="mt-4">
                  <LineChartCanvas
                    labels={labels}
                    values={series(log, metric.key)}
                    color={metric.color}
                    dark={dark}
                    rtl={rtl}
                    height={260}
                    formatValue={formatFor[metric.key]}
                    formatTick={tickFor[metric.key]}
                  />
                </TabsContent>
              ))}
            </Tabs>

            {log.length < 3 ? (
              <p className="text-muted-foreground mt-2 text-[11px]">{t("trends.few")}</p>
            ) : null}

            <div className="mt-5">
              <div className="text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px] font-semibold">
                <Table2 className="size-3.5" />
                {t("trends.latest")}
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="ps-0">{t("trends.date")}</TableHead>
                    <TableHead className="text-end">{t("trends.subs")}</TableHead>
                    <TableHead className="text-end">{t("trends.views")}</TableHead>
                    <TableHead className="text-end">{t("trends.hours")}</TableHead>
                    <TableHead className="pe-0 text-end">{t("trends.v48")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...log]
                    .reverse()
                    .slice(0, 8)
                    .map((row, index, arr) => {
                      const prev = arr[index + 1];
                      const subsDelta =
                        prev && row.subscribers !== null && prev.subscribers !== null
                          ? row.subscribers - prev.subscribers
                          : null;
                      return (
                        <TableRow key={`${row.date}-${index}`}>
                          <TableCell className="ps-0 text-xs font-semibold">{fmtShortDate(row.date, lang)}</TableCell>
                          <TableCell className="text-end text-xs">
                            <span className="num inline-flex items-baseline gap-1" dir="ltr">
                              {fmtNumber(row.subscribers, lang)}
                              {subsDelta !== null && subsDelta !== 0 ? (
                                <span className={subsDelta > 0 ? "text-success" : "text-danger"}>
                                  ({fmtDelta(subsDelta, lang)})
                                </span>
                              ) : null}
                            </span>
                          </TableCell>
                          <TableCell className="num text-end text-xs">{fmtNumber(row.views28, lang)}</TableCell>
                          <TableCell className="num text-end text-xs">{fmtHours(row.hoursLong28 ?? row.hours28, lang)}</TableCell>
                          <TableCell className="num pe-0 text-end text-xs">{fmtNumber(row.views48, lang)}</TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
