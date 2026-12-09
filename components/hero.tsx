"use client";

import { Check, Clock, Sparkles, Target, Users } from "lucide-react";
import { ProgressRing } from "@/components/progress-ring";
import { fmtHours, fmtMultiplier, fmtNumber, fmtPercent } from "@/lib/format";
import { FULL_HOURS, FULL_SUBS, hoursTarget, paceHours } from "@/lib/derive";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/types";

export function Hero({ data, lang, t }: { data: DashboardData; lang: Lang; t: Translate }) {
  const subs = data.metrics.subscribers;
  const hours = hoursTarget(data);
  const hoursProgress = hours.value !== null ? Math.min(1, hours.value / FULL_HOURS) : 0;
  const subsProgress = subs !== null ? Math.min(1, subs / FULL_SUBS) : 0;
  const remaining = hours.value !== null ? Math.max(0, FULL_HOURS - hours.value) : null;
  const pace = paceHours(data).value;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-5 shadow-[0_20px_60px_-40px_rgba(16,18,28,0.5)] sm:p-7">
      <div className="grid-lines pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute -top-28 end-[-8%] size-80 rounded-full bg-brand/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 start-[-6%] size-64 rounded-full bg-accent/15 blur-3xl" />

      <div className="relative grid gap-6 md:grid-cols-[1.5fr_auto] md:items-center">
        <div>
          <div className="text-brand flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em]">
            <Target className="size-3.5" />
            {t("hero.eyebrow")}
          </div>

          <h2 className="mt-2 text-xl font-extrabold leading-snug sm:text-2xl lg:text-[1.75rem]">
            {remaining !== null && remaining > 0
              ? t(hours.estimated ? "hero.remainingEst" : "hero.remaining", {
                  n: fmtNumber(Math.round(remaining), lang),
                })
              : t("hero.allDone")}
          </h2>

          {pace !== null ? (
            <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
              {t("hero.paceLine", { n: fmtHours(pace, lang) })}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
              <Users className="size-3.5" />
              <span className="num inline-flex items-baseline gap-1" dir="ltr">
                {fmtNumber(subs, lang)}
                <span className="opacity-60">/ {fmtNumber(FULL_SUBS, lang)}</span>
              </span>
              <Check className="size-3.5" />
            </span>
            <span className="border-border bg-muted/60 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold">
              <Clock className="size-3.5 opacity-60" />
              <span className="num inline-flex items-baseline gap-1" dir="ltr">
                {fmtHours(hours.value, lang)}
                <span className="text-muted-foreground">/ {fmtNumber(FULL_HOURS, lang)}</span>
              </span>
            </span>
            {subs !== null && subs > FULL_SUBS ? (
              <span className="text-brand bg-brand/10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold">
                <Sparkles className="size-3" />
                {t("money.exceeded")}{" "}
                <span dir="ltr" className="num">
                  {fmtMultiplier(subs / FULL_SUBS, lang)}
                </span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 md:flex-col md:gap-2">
          <ProgressRing value={hoursProgress * 100} size={140} stroke={12}>
            <span className="num text-2xl font-extrabold">{fmtPercent(hoursProgress, lang)}</span>
            <span className="text-muted-foreground text-[10px] font-semibold">
              {t(hours.estimated ? "hero.estimate" : "hero.fromAnalytics")}
            </span>
          </ProgressRing>
          <div className="text-center md:max-w-[9rem]">
            <div className="num text-sm font-bold">{fmtPercent(subsProgress, lang)}</div>
            <div className="text-muted-foreground text-[10px]">{t("hero.subsLine")}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
