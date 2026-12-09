"use client";

import { BadgeCheck, Clock, Info, PlayCircle, Target, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { fmtHours, fmtNumber, fmtPercent } from "@/lib/format";
import {
  EARLY_HOURS,
  EARLY_SUBS,
  FULL_HOURS,
  FULL_SUBS,
  hoursTarget,
  paceHours,
  monthsToTarget,
  paceNeeded,
} from "@/lib/derive";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/types";

function Requirement({
  label,
  value,
  target,
  progress,
  done,
  hint,
  lang,
  icon: Icon,
  format,
}: {
  label: string;
  value: number | null;
  target: number;
  progress: number;
  done: boolean;
  hint?: string;
  lang: Lang;
  icon: typeof Users;
  format: (value: number | null, lang: Lang) => string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Icon className="text-muted-foreground size-3.5" />
          {label}
        </span>
        <span className="num inline-flex items-baseline gap-1 text-xs" dir="ltr">
          <b className={cn(done && "text-success")}>{format(value, lang)}</b>
          <span className="text-muted-foreground"> / {format(target, lang)}</span>
        </span>
      </div>
      <Progress
        value={progress * 100}
        className="mt-1.5 h-1.5"
        indicatorClassName={done ? "bg-success" : undefined}
      />
      <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-[10px]">
        <span className="truncate" dir="auto">
          {hint}
        </span>
        <span className="num shrink-0 font-semibold">{fmtPercent(Math.min(progress, 1), lang)}</span>
      </div>
    </div>
  );
}

export function Monetization({ data, lang, t }: { data: DashboardData; lang: Lang; t: Translate }) {
  const subs = data.metrics.subscribers;
  const hours = hoursTarget(data);
  const paceInfo = paceHours(data);
  const pace = paceInfo.value;
  const uploads = data.videos.length;
  const neededFull = paceNeeded(FULL_HOURS);
  const neededEarly = paceNeeded(EARLY_HOURS);
  const fullMonths = monthsToTarget(hours.value, FULL_HOURS, pace);
  const earlyMonths = monthsToTarget(pace, EARLY_HOURS, pace);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="rise">
        <CardHeader className="pb-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <Target className="text-brand size-4" />
                {t("money.full")}
              </CardTitle>
              <CardDescription className="mt-1">{t("money.full.req")}</CardDescription>
            </div>
            <Badge variant={hours.value !== null && hours.value >= FULL_HOURS ? "success" : "secondary"} className="num">
              {fmtPercent(hours.value !== null ? hours.value / FULL_HOURS : 0, lang)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <Requirement
            label={t("money.subs")}
            value={subs}
            target={FULL_SUBS}
            progress={subs !== null ? subs / FULL_SUBS : 0}
            done={subs !== null && subs >= FULL_SUBS}
            hint={t("money.done")}
            lang={lang}
            icon={Users}
            format={fmtNumber}
          />
          <Requirement
            label={t("money.hours12")}
            value={hours.value}
            target={FULL_HOURS}
            progress={hours.value !== null ? hours.value / FULL_HOURS : 0}
            done={hours.value !== null && hours.value >= FULL_HOURS}
            hint={hours.estimated ? t("money.estimate") : t("money.fromAnalytics")}
            lang={lang}
            icon={Clock}
            format={fmtHours}
          />
          {hours.estimated ? (
            <div className="bg-muted/60 text-muted-foreground flex items-start gap-2 rounded-xl p-2.5 text-[11px] leading-relaxed">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {t("money.hours12.missing")}. {t("money.hours12.hint")}
              </span>
            </div>
          ) : null}
          <div className="border-border/70 border-t pt-3">
            <div className="flex items-baseline justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground">{t("money.pace")}</span>
              <span className="num inline-flex items-baseline gap-1 font-semibold" dir="ltr">
                {fmtHours(pace, lang)} <span className="text-muted-foreground">/ {fmtHours(neededFull, lang)}</span>
              </span>
            </div>
            <Progress
              value={pace !== null ? (pace / neededFull) * 100 : 0}
              className="mt-1.5 h-1.5"
              indicatorClassName="bg-accent"
            />
            {fullMonths !== null ? (
              <p className="text-muted-foreground mt-2 text-[11px]">{t("money.months", { n: fullMonths })}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className="rise" style={{ animationDelay: "80ms" }}>
        <CardHeader className="pb-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <TrendingUp className="text-accent size-4" />
                {t("money.early")}
              </CardTitle>
              <CardDescription className="mt-1">{t("money.early.req")}</CardDescription>
            </div>
            <Badge variant="warning" className="num">
              {fmtPercent(pace !== null ? pace / neededEarly : 0, lang)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <Requirement
            label={t("money.subs")}
            value={subs}
            target={EARLY_SUBS}
            progress={subs !== null ? subs / EARLY_SUBS : 0}
            done={subs !== null && subs >= EARLY_SUBS}
            hint={t("money.done")}
            lang={lang}
            icon={Users}
            format={fmtNumber}
          />
          <Requirement
            label={t("money.uploads")}
            value={uploads}
            target={3}
            progress={uploads / 3}
            done={uploads >= 3}
            hint={t("money.uploads.req")}
            lang={lang}
            icon={PlayCircle}
            format={fmtNumber}
          />
          <Requirement
            label={t("money.pace")}
            value={pace}
            target={neededEarly}
            progress={pace !== null ? pace / neededEarly : 0}
            done={pace !== null && pace >= neededEarly}
            hint={t("money.pace.need")}
            lang={lang}
            icon={Clock}
            format={fmtHours}
          />
          {earlyMonths !== null && earlyMonths > 0 ? (
            <p className="text-muted-foreground text-[11px]">{t("money.months", { n: earlyMonths })}</p>
          ) : null}
          <div className="bg-muted/60 text-muted-foreground flex items-start gap-2 rounded-xl p-2.5 text-[11px] leading-relaxed">
            <BadgeCheck className="mt-0.5 size-3.5 shrink-0" />
            <span>{t("money.note.shorts")}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
