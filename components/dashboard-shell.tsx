"use client";

import { AlertTriangle, ExternalLink, Flame, Globe2, LineChart, PlayCircle, Target, Trophy } from "lucide-react";
import { Hero } from "@/components/hero";
import { KpiGrid } from "@/components/kpi-grid";
import { Monetization } from "@/components/monetization";
import { Trends } from "@/components/trends";
import { Topics } from "@/components/topics";
import { Videos } from "@/components/videos";
import { Competitors } from "@/components/competitors";
import { Audience } from "@/components/audience";
import { ActionsToday } from "@/components/vidiq/actions-today";
import { First30 } from "@/components/vidiq/first30";
import { ContentSplit } from "@/components/vidiq/content-split";
import { PublishInsight } from "@/components/vidiq/publish-insight";
import { First48Alert } from "@/components/vidiq/first48-alert";
import type { First48Report } from "@/lib/first48";
import type { AudienceData } from "@/lib/audience";
import { Footer } from "@/components/footer";
import { SectionHeading } from "@/components/section-heading";
import { Badge } from "@/components/ui/badge";
import { usePrefs } from "@/components/prefs";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import type { DashboardData } from "@/lib/parse";

export function DashboardShell({
  data,
  audience,
  sheetUrl,
  kind = "sheet",
  channel = null,
  note = null,
  first48 = null,
}: {
  data: DashboardData;
  audience: AudienceData;
  sheetUrl: string;
  /** Where the numbers came from: the active channel's Analytics, or the Sheet. */
  kind?: "analytics" | "sheet";
  channel?: { id: string; title: string } | null;
  note?: string | null;
  /** Fresh uploads against the channel's own median pace, when it could be read. */
  first48?: First48Report | null;
}) {
  const { lang, dark, t } = usePrefs();
  const rtl = lang === "ar";
  const source = data.meta.source;
  const sourceLabel =
    kind === "analytics"
      ? t("source.analytics")
      : source === "live"
        ? t("source.live")
        : source === "mixed"
          ? t("source.mixed")
          : t("source.snapshot");
  const channelName = channel ? channel.title || channel.id : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Badge
          variant={kind === "analytics" || source === "live" ? "success" : source === "mixed" ? "warning" : "outline"}
          className="gap-1.5"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              kind === "analytics" || source === "live"
                ? "bg-success"
                : source === "mixed"
                  ? "bg-warning"
                  : "bg-muted-foreground",
            )}
          />
          {sourceLabel}
        </Badge>
        <p className="text-muted-foreground text-[11px] sm:text-xs">
          {t("header.updated")} {fmtDate(data.metrics.updatedAt, lang)}
        </p>
        {channelName ? (
          <p className="text-muted-foreground inline-flex items-center gap-1 text-[11px] sm:text-xs">
            {t("home.channel")}{" "}
            <span className="text-foreground font-semibold" dir="auto">
              {channelName}
            </span>
          </p>
        ) : null}
        {kind === "sheet" ? (
          <a
            href={sheetUrl}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px] transition-colors sm:text-xs"
          >
            <ExternalLink className="size-3" />
            {t("header.openSheet")}
          </a>
        ) : null}
      </div>

      {note ? (
        <p className="text-muted-foreground bg-muted/60 rounded-xl px-3 py-2 text-[11px] leading-relaxed">{note}</p>
      ) : null}

      {kind === "sheet" && data.meta.source !== "live" ? (
        <div className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-[11px] leading-relaxed text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{t(data.meta.source === "mixed" ? "banner.mixed" : "banner.snapshot")}</span>
        </div>
      ) : null}

      {first48 && first48.baseline > 0 ? <First48Alert report={first48} /> : null}

      <Hero data={data} lang={lang} t={t} />
      <KpiGrid data={data} lang={lang} t={t} />

      <ActionsToday />

      <section className="space-y-3">
        <SectionHeading id="money" icon={Target} title={t("money.title")} subtitle={t("money.subtitle")} />
        <Monetization data={data} lang={lang} t={t} />
      </section>

      <section className="space-y-3">
        <SectionHeading id="trends" icon={LineChart} title={t("trends.title")} subtitle={t("trends.subtitle")} />
        <Trends data={data} lang={lang} t={t} dark={dark} rtl={rtl} />
      </section>

      <section className="space-y-3">
        <SectionHeading id="audience" icon={Globe2} title={t("aud.title")} subtitle={t("aud.subtitle")} />
        <Audience audience={audience} lang={lang} t={t} />
      </section>

      {data.topics.length > 0 ? (
      <section className="space-y-3">
        <SectionHeading id="topics" icon={Flame} title={t("topics.title")} subtitle={t("topics.subtitle")} />
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px]">{t("topics.note")}</p>
        <Topics data={data} lang={lang} t={t} />
      </section>
      ) : null}

      <section className="space-y-3">
        <SectionHeading id="videos" icon={PlayCircle} title={t("videos.title")} subtitle={t("videos.subtitle")} />
        <Videos data={data} lang={lang} t={t} dark={dark} rtl={rtl} />
      </section>

      <First30 />
      <ContentSplit />
      <PublishInsight />

      {data.competitors.length > 0 ? (
      <section className="space-y-3">
        <SectionHeading id="competitors" icon={Trophy} title={t("comp.title")} subtitle={t("comp.subtitle")} />
        <Competitors data={data} lang={lang} t={t} />
      </section>
      ) : null}

      <Footer data={data} lang={lang} t={t} sheetUrl={sheetUrl} kind={kind} />
    </div>
  );
}
