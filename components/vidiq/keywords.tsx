"use client";

import { useState } from "react";
import { AlertTriangle, RefreshCw, Search, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, ScorePill, Thumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { KeywordAnalysis, OwnKeywordMatch } from "@/lib/vidiq";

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
  const [error, setError] = useState<{ code: string; message?: string; reason?: string } | null>(null);
  const [own, setOwn] = useState<OwnKeywordMatch | null>(null);
  const [resetsAt, setResetsAt] = useState<string | null>(null);
  const [missingKey, setMissingKey] = useState(!configured);
  const [analysis, setAnalysis] = useState<KeywordAnalysis | null>(null);

  async function run(query: string) {
    const value = query.trim();
    if (!value || loading) return;
    setQ(value);
    setLoading(true);
    setError(null);
    setOwn(null);
    setResetsAt(null);
    try {
      const res = await fetch(`/api/youtube/keyword?q=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = (await res.json()) as {
        configured?: boolean;
        analysis?: KeywordAnalysis;
        error?: { code: string; message?: string; reason?: string };
        own?: OwnKeywordMatch | null;
        quota?: { exhausted: boolean; resetsAt: string | null };
      };
      if (json.configured === false) {
        setMissingKey(true);
        setAnalysis(null);
        return;
      }
      if (json.error) {
        setAnalysis(null);
        setError(json.error);
        setOwn(json.own ?? null);
        setResetsAt(json.quota?.resetsAt ?? null);
        return;
      }
      if (!res.ok || !json.analysis) throw new Error("bad");
      setAnalysis(json.analysis);
    } catch (e) {
      setError({ code: "network", message: e instanceof Error ? e.message : String(e) });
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
      {error ? <KeywordError error={error} resetsAt={resetsAt} onRetry={() => void run(q)} retrying={loading} /> : null}
      {error && own ? <OwnFallback own={own} /> : null}
      {analysis && analysis.results === 0 ? (
        <p className="text-danger text-xs font-semibold">{t("kw.noResults")}</p>
      ) : null}
      {!analysis && !missingKey && !error ? (
        <p className="text-muted-foreground py-8 text-center text-xs">{t("kw.empty")}</p>
      ) : null}

      {analysis && analysis.results > 0 ? (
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

function KeywordError({
  error,
  resetsAt,
  onRetry,
  retrying,
}: {
  error: { code: string; message?: string; reason?: string };
  resetsAt: string | null;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { t } = usePrefs();
  const cause =
    error.code === "quota"
      ? t("kw.err.quota")
      : error.code === "key"
        ? t("kw.err.key")
        : error.code === "disabled"
          ? t("kw.err.disabled")
          : error.code === "forbidden"
            ? t("kw.err.forbidden")
            : error.code === "network"
              ? t("kw.err.network")
              : t("kw.err.http");
  const resetText = resetsAt
    ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
        new Date(resetsAt),
      )
    : null;

  return (
    <Card className="border-red-500/30 bg-red-500/5">
      <CardContent className="space-y-2 p-4 text-sm">
        <p className="flex items-center gap-2 font-extrabold">
          <AlertTriangle className="size-4 text-red-500" /> {t("kw.errTitle")}
        </p>
        <p className="text-xs leading-relaxed">{cause}</p>
        {error.code === "quota" && resetText ? (
          <p className="text-xs font-semibold">{t("kw.errReset", { t: resetText })}</p>
        ) : null}
        {error.message ? (
          <div className="space-y-1">
            <p className="text-muted-foreground text-[11px] font-semibold">{t("kw.errGoogle")}</p>
            <p className="text-muted-foreground font-mono text-[11px] break-words" dir="ltr">
              {error.message}
            </p>
          </div>
        ) : null}
        <Button size="sm" variant="outline" onClick={onRetry} disabled={retrying}>
          <RefreshCw className={retrying ? "size-3.5 animate-spin" : "size-3.5"} /> {t("kw.retry")}
        </Button>
      </CardContent>
    </Card>
  );
}

/** What we can still say when search.list is unavailable: his own uploads. */
function OwnFallback({ own }: { own: OwnKeywordMatch }) {
  const { lang, t } = usePrefs();
  return (
    <Card className="border-brand/30 bg-brand/5">
      <CardContent className="space-y-3 p-4 text-sm">
        <p className="flex items-center gap-2 font-extrabold">
          <Video className="text-brand size-4" /> {t("kw.ownTitle")}
        </p>
        <p className="text-muted-foreground text-xs leading-relaxed">{t("kw.ownBody", { q: own.query })}</p>
        {own.matched.length ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-sm font-extrabold">{fmtNumber(own.matched.length, lang)}</p>
                <p className="text-muted-foreground text-[11px]">{t("kw.ownMatched")}</p>
              </div>
              <div>
                <p className="text-sm font-extrabold">{fmtCompact(own.totalViews, lang)}</p>
                <p className="text-muted-foreground text-[11px]">{t("kw.ownTotal")}</p>
              </div>
              <div>
                <p className="text-sm font-extrabold">{fmtCompact(own.medianViews, lang)}</p>
                <p className="text-muted-foreground text-[11px]">{t("kw.ownMedian")}</p>
              </div>
              <div>
                <p className="text-sm font-extrabold">{fmtCompact(own.channelMedianViews, lang)}</p>
                <p className="text-muted-foreground text-[11px]">{t("kw.ownChannelMedian")}</p>
              </div>
            </div>
            <div className="divide-y divide-border/60">
              {own.matched.slice(0, 6).map((row) => (
                <div key={row.id} className="flex items-center gap-3 py-2">
                  <Thumb title={row.title} />
                  <div className="min-w-0 flex-1">
                    <a
                      href={`https://www.youtube.com/watch?v=${row.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-brand block truncate text-xs font-bold"
                    >
                      {row.title}
                    </a>
                    <span className="text-muted-foreground flex items-center gap-2 text-[11px] tabular-nums sm:hidden">
                      <span dir="auto">{fmtCompact(row.views, lang)}</span>
                      <span dir="auto">
                        {fmtNumber(row.viewsPerHour, lang)} {t("out.vph")}
                      </span>
                    </span>
                  </div>
                  <span className="text-muted-foreground hidden shrink-0 items-center gap-2 text-[11px] tabular-nums sm:flex">
                    <span dir="auto">{fmtCompact(row.views, lang)}</span>
                    <span dir="auto">
                      {fmtNumber(row.viewsPerHour, lang)} {t("out.vph")}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs font-semibold">{t("kw.ownEmpty")}</p>
        )}
      </CardContent>
    </Card>
  );
}
