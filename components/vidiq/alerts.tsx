"use client";

import { Flame, Siren } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, VideoThumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";

export interface AlertItem {
  id: string;
  title: string;
  thumbnail?: string;
  channelTitle: string;
  views: number;
  viewsPerDay: number;
  ageDays: number;
  seed: string;
  isShort: boolean;
}

export function AlertsBoard({
  configured,
  alerts,
  topicsCount,
}: {
  configured: boolean;
  alerts: AlertItem[];
  topicsCount: number;
}) {
  const { lang, t } = usePrefs();
  return (
    <div className="space-y-4">
      <SectionHeading icon={Siren} title={t("alerts.title")} subtitle={t("alerts.subtitle")} />
      <HonestNote textKey="alerts.honest" />
      {!configured ? <SetupCard /> : null}
      {!configured && topicsCount > 0 ? (
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
          {t("out.fromSheet")}
        </p>
      ) : null}
      {configured && alerts.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-xs">{t("alerts.empty")}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {alerts.map((alert) => (
          <Card key={alert.id}>
            <CardContent className="flex items-start gap-3 p-4">
              <VideoThumb id={alert.id} title={alert.title} thumbnail={alert.thumbnail} className="w-20 sm:w-24" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={`https://www.youtube.com/watch?v=${alert.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-brand text-xs font-bold leading-snug sm:text-sm"
                  >
                    {alert.title}
                  </a>
                  <Badge variant="danger" className="shrink-0 gap-1">
                    <Flame className="size-3" />
                    {t("alerts.hot")}
                  </Badge>
                </div>
                <p className="text-muted-foreground truncate text-[11px]">
                  {alert.channelTitle}
                  <span className="mx-1 opacity-40">·</span>
                  {t("alerts.seed", { q: alert.seed })}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-1.5 text-[11px] font-bold">
                  <span className="text-success">
                    {fmtNumber(alert.viewsPerDay, lang)} {t("alerts.vpd")}
                  </span>
                  <span>{fmtCompact(alert.views, lang)} {t("common.views")}</span>
                  <span className="text-muted-foreground">
                    {alert.ageDays < 1 ? t("alerts.ageToday") : t("alerts.age", { n: alert.ageDays })}
                  </span>
                  {alert.isShort ? <Badge variant="secondary">{t("out.short")}</Badge> : null}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
