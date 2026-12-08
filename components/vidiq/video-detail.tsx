"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  MessageSquare,
  MousePointerClick,
  Percent,
  Share2,
  Target,
  ThumbsUp,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { LineChart } from "@/components/charts/chart";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { VideoThumb } from "@/components/vidiq/score";
import { videoStatsTexts } from "@/components/vidiq/video-stats-texts";
import { VideoInsightPanel } from "@/components/studio/insight";
import { fmtCompact, fmtNumber, fmtShortDate } from "@/lib/format";
import type { OneVideoState } from "@/lib/video-table";

function fill(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

function fmtDur(sec: number): string {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Kpi({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <span className="bg-brand/10 text-brand grid size-8 place-items-center rounded-lg">
          <Icon className="size-4" />
        </span>
        <p className="pt-1 text-lg font-extrabold tabular-nums">{value}</p>
        <p className="text-muted-foreground text-[11px] font-semibold">{label}</p>
      </CardContent>
    </Card>
  );
}

export function VideoDetail({ state }: { state: OneVideoState }) {
  const { lang, dark } = usePrefs();
  const x = videoStatsTexts[lang];
  const rtl = lang === "ar";
  const [metric, setMetric] = useState<"views" | "hours">("views");

  const back = (
    <Link
      href="/outliers"
      className="text-muted-foreground hover:text-brand inline-flex items-center gap-1.5 text-xs font-semibold"
    >
      <ArrowRight className={rtl ? "size-3.5" : "size-3.5 rotate-180"} />
      {x.back}
    </Link>
  );

  if (state.kind === "setup") {
    return (
      <div className="space-y-4">
        {back}
        <SetupCard />
      </div>
    );
  }

  if (state.kind === "signin") {
    return (
      <div className="space-y-4">
        {back}
        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="text-sm font-semibold">{x.signIn}</p>
            <a href="/api/google/login">
              <Button size="sm">{x.signInBtn}</Button>
            </a>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        {back}
        <Card>
          <CardContent className="p-5 text-xs" dir="auto">
            {fill(x.error, { e: state.message })}
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = state.data;
  const row = data.row;
  // YouTube's own "suggested next to this video" list, from the traffic-sources report.
  const suggested = (data.insight?.related ?? [])
    .filter((r) => /^[A-Za-z0-9_-]{4,20}$/.test(r.label))
    .slice(0, 10);
  const labels = data.daily.map((d) => fmtShortDate(d.date, lang));
  const values = data.daily.map((d) => (metric === "views" ? d.views : Math.round(d.hours * 10) / 10));

  return (
    <div className="space-y-5">
      {back}

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
          <VideoThumb id={row.id} title={row.title} className="w-full sm:w-44" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base leading-snug font-extrabold sm:text-lg" dir="auto">
                {row.title}
              </h1>
              {state.kind === "mock" ? <Badge variant="warning">{x.mockNote}</Badge> : null}
            </div>
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
              {row.publishedAt ? (
                <span>
                  {x.published}: {fmtShortDate(row.publishedAt, lang)}
                </span>
              ) : null}
              <span>
                {x.duration}: {fmtDur(row.durationSec)}
              </span>
              <span dir="ltr">
                {data.period.start} → {data.period.end}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a href={`https://www.youtube.com/watch?v=${row.id}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline">
                  <ExternalLink className="size-3.5" />
                  {x.openYouTube}
                </Button>
              </a>
              <a
                href={`/api/export/video?id=${encodeURIComponent(row.id)}&days=${data.period.days}`}
                download
                title={x.downloadHint}
              >
                <Button size="sm">
                  <Download className="size-3.5" />
                  {x.download}
                </Button>
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi icon={Eye} label={x.kpiViews} value={fmtNumber(row.views, lang)} />
        <Kpi icon={Clock} label={x.kpiHours} value={fmtNumber(row.hours, lang, 1)} />
        <Kpi icon={Clock} label={x.kpiAvg} value={fmtDur(row.avgViewSec)} />
        <Kpi icon={Percent} label={x.kpiPct} value={row.avgViewPct ? `${fmtNumber(row.avgViewPct, lang, 1)}%` : "—"} />
        <Kpi icon={UserPlus} label={x.kpiSubs} value={fmtNumber(row.subsNet, lang)} />
        <Kpi icon={Target} label={x.kpiImp} value={row.impressions === null ? "—" : fmtCompact(row.impressions, lang)} />
        <Kpi icon={MousePointerClick} label={x.kpiCtr} value={row.ctr === null ? "—" : `${fmtNumber(row.ctr, lang, 1)}%`} />
        <Kpi icon={ThumbsUp} label={x.kpiLikes} value={fmtNumber(row.likes, lang)} />
        <Kpi icon={MessageSquare} label={x.kpiComments} value={fmtNumber(row.comments, lang)} />
        <Kpi icon={Share2} label={x.kpiShares} value={fmtNumber(row.shares, lang)} />
      </div>

      {suggested.length ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">{x.suggestedTitle}</h2>
              <span className="text-muted-foreground text-[11px] font-semibold">
                {x.suggestedNote}
              </span>
            </div>
            <div className="flex snap-x gap-3 overflow-x-auto pb-2">
              {suggested.map((v) => (
                <a
                  key={v.label}
                  href={`https://www.youtube.com/watch?v=${v.label}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group w-44 shrink-0 snap-start space-y-1.5"
                >
                  <VideoThumb id={v.label} title={v.title ?? v.label} className="w-44" />
                  <p className="group-hover:text-brand line-clamp-2 text-[11px] font-semibold" dir="auto">
                    {v.title ?? v.label}
                  </p>
                  <p className="text-muted-foreground text-[10px] tabular-nums">
                    {fmtCompact(v.views, lang)} {x.suggestedViews} · {fmtNumber(v.hours, lang, 1)} {x.suggestedHours}
                  </p>
                </a>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <p className="text-muted-foreground text-[11px] leading-relaxed">
        {data.reach && data.reach.state === "ok"
          ? fill(x.reachNote, { n: data.reach.days, start: data.period.start, end: data.period.end })
          : x.reachNone}
      </p>

      {data.daily.length ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">{metric === "views" ? x.trend : x.trendHours}</h2>
              <div className="flex gap-1.5">
                <Button size="sm" variant={metric === "views" ? "default" : "outline"} onClick={() => setMetric("views")}>
                  {x.kpiViews}
                </Button>
                <Button size="sm" variant={metric === "hours" ? "default" : "outline"} onClick={() => setMetric("hours")}>
                  {x.kpiHours}
                </Button>
              </div>
            </div>
            <LineChart
              labels={labels}
              values={values}
              color="#6366f1"
              dark={dark}
              rtl={rtl}
              height={240}
              formatValue={(v) => fmtNumber(v, lang, metric === "hours" ? 1 : 0)}
            />
          </CardContent>
        </Card>
      ) : null}

      <VideoInsightPanel
          initial={data.insight}
          videos={[
            {
              id: row.id,
              title: row.title,
              views: row.views,
              hours: row.hours,
              avgSec: row.avgViewSec,
              avgPct: row.avgViewPct,
              subs: row.subsGained,
            },
          ]}
          mock={state.kind === "mock"}
        />

      {data.warnings.length ? (
        <p className="text-muted-foreground text-[11px]" dir="auto">
          {data.warnings.slice(0, 3).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
