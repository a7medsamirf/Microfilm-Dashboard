"use client";

import { ArrowDownRight, ArrowUpRight, Clock, Eye, Minus, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Sparkline } from "@/components/sparkline";
import { cn } from "@/lib/utils";
import { fmtDelta, fmtHours, fmtNumber } from "@/lib/format";
import { deltaOf, series } from "@/lib/derive";
import type { Dict, Lang, Translate } from "@/lib/i18n";
import type { DashboardData, LogRow } from "@/lib/parse";

type MetricKey = keyof Omit<LogRow, "date" | "dateISO">;

const CARDS: Array<{
  key: MetricKey;
  metric: "views28" | "hoursLong28" | "subscribers" | "views48";
  label: keyof Dict;
  sub: keyof Dict;
  color: string;
  Icon: typeof Eye;
  hours?: boolean;
}> = [
  { key: "views28", metric: "views28", label: "kpi.views28", sub: "kpi.views28.sub", color: "#6366f1", Icon: Eye },
  { key: "hoursLong28", metric: "hoursLong28", label: "kpi.hours28", sub: "kpi.hours28.sub", color: "#8b5cf6", Icon: Clock, hours: true },
  { key: "subscribers", metric: "subscribers", label: "kpi.subs", sub: "kpi.subs.sub", color: "#10b981", Icon: Users },
  { key: "views48", metric: "views48", label: "kpi.views48", sub: "kpi.views48.sub", color: "#f59e0b", Icon: Eye },
];

export function KpiGrid({ data, lang, t }: { data: DashboardData; lang: Lang; t: Translate }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {CARDS.map((card, index) => {
        const value = card.metric === "hoursLong28" ? (data.metrics.hoursLong28 ?? data.metrics.hours28) : data.metrics[card.metric];
        const delta = deltaOf(data.log, card.key);
        const trend = series(data.log, card.key);
        const formatted = card.hours ? fmtHours(value, lang) : fmtNumber(value, lang);
        const hasDelta = delta !== null && delta !== 0;

        return (
          <Card
            key={card.key}
            className="rise overflow-hidden p-4 sm:p-5"
            style={{ animationDelay: `${index * 70}ms` }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-muted-foreground flex items-center gap-2 text-[11px] font-semibold sm:text-xs">
                <span
                  className="grid size-7 place-items-center rounded-xl"
                  style={{ backgroundColor: `${card.color}1a`, color: card.color }}
                >
                  <card.Icon className="size-3.5" />
                </span>
                {t(card.label)}
              </div>
              <Sparkline values={trend} color={card.color} width={64} height={26} />
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="num text-[1.6rem] font-extrabold leading-none sm:text-3xl">{formatted}</span>
              <span className="text-muted-foreground text-[10px] sm:text-[11px]">{t(card.sub)}</span>
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
              {delta === null ? (
                <span className="text-muted-foreground">{t("kpi.first")}</span>
              ) : delta === 0 ? (
                <span className="text-muted-foreground inline-flex items-center gap-1">
                  <Minus className="size-3" />
                  {t("kpi.noChange")}
                </span>
              ) : (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold",
                    hasDelta && delta > 0 ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
                  )}
                >
                  {delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
                  <span dir="ltr">{fmtDelta(delta, lang)}</span>
                </span>
              )}
              {delta !== null ? <span className="text-muted-foreground">{t("kpi.vsPrev")}</span> : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
