"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Globe2, Flame, LineChart, PlayCircle, Target, Trophy } from "lucide-react";
import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { KpiGrid } from "@/components/kpi-grid";
import { Monetization } from "@/components/monetization";
import { Trends } from "@/components/trends";
import { Topics } from "@/components/topics";
import { Videos } from "@/components/videos";
import { Competitors } from "@/components/competitors";
import { Audience } from "@/components/audience";
import type { AudienceData } from "@/lib/audience";
import { Footer } from "@/components/footer";
import { SectionHeading } from "@/components/section-heading";
import { makeT, type Lang } from "@/lib/i18n";
import type { DashboardData } from "@/lib/parse";

export function DashboardShell({
  data,
  audience,
  initialLang,
  sheetUrl,
}: {
  data: DashboardData;
  audience: AudienceData;
  initialLang: Lang;
  sheetUrl: string;
}) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [dark, setDark] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const t = makeT(lang);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const toggleLang = useCallback(() => {
    setLang((current) => {
      const next: Lang = current === "ar" ? "en" : "ar";
      document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setDark(next === "dark");
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetch("/api/refresh", { method: "POST", cache: "no-store" });
      router.refresh();
    } catch {
      // the header keeps its last state; the next visit retries
    } finally {
      window.setTimeout(() => setRefreshing(false), 700);
    }
  }, [router]);

  const rtl = lang === "ar";

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        data={data}
        lang={lang}
        t={t}
        sheetUrl={sheetUrl}
        refreshing={refreshing}
        onRefresh={refresh}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-5 sm:px-6 sm:py-6">
        {data.meta.source !== "live" ? (
          <div className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-[11px] leading-relaxed text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{t(data.meta.source === "mixed" ? "banner.mixed" : "banner.snapshot")}</span>
          </div>
        ) : null}

        <Hero data={data} lang={lang} t={t} />
        <KpiGrid data={data} lang={lang} t={t} />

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
          <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px]">{t("topics.note")}</p>
          <Topics data={data} lang={lang} t={t} />
        </section>

        <section className="space-y-3">
          <SectionHeading id="videos" icon={PlayCircle} title={t("videos.title")} subtitle={t("videos.subtitle")} />
          <Videos data={data} lang={lang} t={t} dark={dark} rtl={rtl} />
        </section>

        <section className="space-y-3">
          <SectionHeading id="competitors" icon={Trophy} title={t("comp.title")} subtitle={t("comp.subtitle")} />
          <Competitors data={data} lang={lang} t={t} />
        </section>

        <Footer data={data} lang={lang} t={t} sheetUrl={sheetUrl} />
      </main>
    </div>
  );
}
