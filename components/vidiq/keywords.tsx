"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, ScorePill, Thumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { KeywordAnalysis } from "@/lib/vidiq";

export function KeywordsTool({
  configured,
  suggestions,
}: {
  configured: boolean;
  suggestions: string[];
}) {
  const { lang, t } = usePrefs();
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [missingKey, setMissingKey] = useState(!configured);
  const [analysis, setAnalysis] = useState<KeywordAnalysis | null>(null);

  async function run(query: string) {
    const value = query.trim();
    if (!value || loading) return;
    setQ(value);
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/youtube/keyword?q=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = await res.json();
      if (json.configured === false) {
        setMissingKey(true);
        setAnalysis(null);
        return;
      }
      if (!res.ok || !json.analysis) throw new Error("bad");
      setAnalysis(json.analysis as KeywordAnalysis);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  const trendKey =
    analysis?.trend === "rising" ? "kw.trend.rising" : analysis?.trend === "falling" ? "kw.trend.falling" : "kw.trend.steady";

  return (
    <div className="space-y-4">
      <SectionHeading icon={Search} title={t("kw.title")} subtitle={t("kw.subtitle")} />
      <HonestNote textKey="kw.honest" />

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(q);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("kw.placeholder")}
          className="bg-card border-border/80 focus:border-brand min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
        />
        <Button type="submit" disabled={loading || !q.trim()}>
          <Search className="size-3.5" />
          {loading ? t("kw.loading") : t("kw.button")}
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground text-[11px] font-semibold">{t("kw.suggest")}</span>
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => void run(s)}
            className="bg-muted hover:bg-brand/12 hover:text-brand rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
          >
            {s}
          </button>
        ))}
      </div>

      {missingKey ? <SetupCard /> : null}
      {error ? <p className="text-danger text-xs font-semibold">{t("kw.error")}</p> : null}
      {!analysis && !missingKey && !error ? (
        <p className="text-muted-foreground py-8 text-center text-xs">{t("kw.empty")}</p>
      ) : null}

      {analysis ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-around gap-4">
                <ScorePill value={analysis.demand} label={t("kw.demand")} />
                <ScorePill value={analysis.competition} label={t("kw.competition")} />
                <ScorePill value={analysis.score} label={t("kw.score")} />
                <div className="flex flex-col items-center gap-1">
                  <Badge
                    variant={analysis.trend === "rising" ? "success" : analysis.trend === "falling" ? "danger" : "secondary"}
                    className="px-3 py-1 text-xs"
                  >
                    {t(trendKey)}
                  </Badge>
                  <span className="text-muted-foreground text-[11px] font-semibold">{t("kw.trend")}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-4 text-center sm:grid-cols-4">
                <div>
                  <p className="text-sm font-extrabold">{fmtCompact(analysis.medianViews, lang)}</p>
                  <p className="text-muted-foreground text-[11px]">{t("kw.medianViews")}</p>
                </div>
                <div>
                  <p className="text-sm font-extrabold">{fmtCompact(analysis.medianViewsPerDay, lang)}</p>
                  <p className="text-muted-foreground text-[11px]">{t("kw.medianVpd")}</p>
                </div>
                <div>
                  <p className="text-sm font-extrabold">{Math.round(analysis.freshShare * 100)}%</p>
                  <p className="text-muted-foreground text-[11px]">{t("kw.fresh")}</p>
                </div>
                <div>
                  <p className="text-sm font-extrabold">
                    {analysis.medianChannelSubs === null ? "—" : fmtCompact(analysis.medianChannelSubs, lang)}
                  </p>
                  <p className="text-muted-foreground text-[11px]">{t("kw.medianSubs")}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{t("kw.demand")}</span>
                  <span>{analysis.demand}/100</span>
                </div>
                <Progress value={analysis.demand} />
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{t("kw.competition")}</span>
                  <span>{analysis.competition}/100</span>
                </div>
                <Progress value={analysis.competition} indicatorClassName="bg-warning" />
              </div>
            </CardContent>
          </Card>

          <p className="text-muted-foreground text-[11px] font-semibold">
            {analysis.results} {t("kw.results")}
          </p>
          <Card>
            <CardContent className="divide-y divide-border/60 p-0">
              {analysis.videos.slice(0, 12).map((video) => (
                <div key={video.id} className="flex items-center gap-3 px-4 py-3">
                  <Thumb title={video.title} />
                  <div className="min-w-0 flex-1">
                    <a
                      href={`https://www.youtube.com/watch?v=${video.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-brand block truncate text-xs font-bold sm:text-sm"
                    >
                      {video.title}
                    </a>
                    <p className="text-muted-foreground truncate text-[11px]">{video.channelTitle}</p>
                  </div>
                  <div className="shrink-0 text-end">
                    <p className="text-xs font-extrabold">{fmtCompact(video.views, lang)}</p>
                    <p className="text-muted-foreground text-[10px]">
                      {fmtNumber(video.viewsPerDay, lang)} {t("kw.table.vpd")}
                    </p>
                  </div>
                  <div className="hidden w-20 shrink-0 text-end sm:block">
                    <p className="text-xs font-bold">{video.subs === null ? "—" : fmtCompact(video.subs, lang)}</p>
                    <p className="text-muted-foreground text-[10px]">{t("kw.table.subs")}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
