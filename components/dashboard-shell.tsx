"use client";

import { Flame, Globe2, LineChart, PlayCircle, Target, Trophy } from "lucide-react";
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
import { SameAge } from "@/components/vidiq/same-age";
import type { First48Report } from "@/lib/first48";
import type { AudienceData } from "@/lib/audience";
import type { TopicsStatus } from "@/lib/home-data";
import { Footer } from "@/components/footer";
import { SectionHeading } from "@/components/section-heading";
import { Badge } from "@/components/ui/badge";
import { usePrefs } from "@/components/prefs";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import type { Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/types";

/** The line under «مواضيع النهارده»: where the list came from, or why there is none. */
function topicsNote(status: TopicsStatus, t: Translate): string {
  if (status.kind === "api") {
    const base = t("topics.fromTrending", { n: status.videos });
    return status.detail ? `${base} ${t("topics.partial", { detail: status.detail })}` : base;
  }
  if (status.kind === "no_key") return t("topics.noKey");
  if (status.kind === "error") return t("topics.apiError", { detail: status.detail ?? "" });
  return t("topics.apiEmpty");
}

export function DashboardShell({
  data,
  audience,
  channel = null,
  first48 = null,
  topics,
}: {
  data: DashboardData;
  audience: AudienceData;
  channel?: { id: string; title: string } | null;
  /** Fresh uploads against the channel's own median pace, when it could be read. */
  first48?: First48Report | null;
  /** Where «مواضيع النهارده» came from on this render. */
  topics: TopicsStatus;
}) {
  const { lang, dark, t } = usePrefs();
  const rtl = lang === "ar";
  const live = data.meta.source === "analytics";
  const sourceLabel = live ? t("source.analytics") : t("source.none");
  const channelName = channel ? channel.title || channel.id : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Badge variant={live ? "success" : "outline"} className="gap-1.5">
          <span className={cn("size-1.5 rounded-full", live ? "bg-success" : "bg-muted-foreground")} />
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
      </div>

      <p className="text-muted-foreground bg-muted/60 rounded-xl px-3 py-2 text-[11px] leading-relaxed">
        {t("home.note")}
      </p>

      {first48 && first48.baseline > 0 ? <First48Alert report={first48} /> : null}

      <Hero data={data} lang={lang} t={t} />
      <KpiGrid data={data} lang={lang} t={t} />

      {/* The morning read: the last uploads side by side at the same age, before anything else. */}
      <SameAge />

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

      <section className="space-y-3">
        <SectionHeading id="topics" icon={Flame} title={t("topics.title")} subtitle={t("topics.subtitle")} />
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
          {topicsNote(topics, t)}
        </p>
        <Topics data={data} lang={lang} t={t} />
      </section>

      <section className="space-y-3">
        <SectionHeading id="videos" icon={PlayCircle} title={t("videos.title")} subtitle={t("videos.subtitle")} />
        <Videos data={data} lang={lang} t={t} dark={dark} rtl={rtl} />
      </section>

      <First30 />
      <ContentSplit />
      <PublishInsight />

      <section className="space-y-3">
        <SectionHeading id="competitors" icon={Trophy} title={t("comp.title")} subtitle={t("comp.subtitle")} />
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
          {t("comp.fromTracked")}
        </p>
        <Competitors data={data} lang={lang} t={t} />
      </section>

      <Footer data={data} lang={lang} t={t} />
    </div>
  );
}
