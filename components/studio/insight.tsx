"use client";

import { useCallback, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, Eye, MousePointerClick, Search, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionHeading } from "@/components/section-heading";
import { MultiLineChart } from "@/components/charts/chart";
import { usePrefs } from "@/components/prefs";
import { fmtNumber, fmtShortDate } from "@/lib/format";
import type { ReachData, SourceDetailRow, VideoInsight, VideoRow } from "@/lib/studio";
import { studioTexts } from "@/components/studio/texts";
import { VideoThumb } from "@/components/vidiq/score";

/** Same shape as the server-side video id check; kept local so this client file stays server-free. */
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{4,20}$/;

function fill(s: string, vars: Record<string, string | number>) {
  let out = s;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

function clock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function SourceTable({
  rows,
  empty,
  lang,
  scroll,
  firstColumn,
}: {
  rows: SourceDetailRow[];
  empty: string;
  lang: "ar" | "en";
  /** Long lists keep ten rows in view and scroll inside their own box. */
  scroll?: boolean;
  /** Header of the first column: "term" for search terms, "video" for suggested videos. */
  firstColumn?: string;
}) {
  const x = studioTexts[lang];
  if (!rows.length) return <p className="text-muted-foreground text-xs">{empty}</p>;
  const boxed = Boolean(scroll) && rows.length > 10;
  return (
    <div className="space-y-1">
      <div className={boxed ? "max-h-[40rem] overflow-y-auto rounded-xl border" : undefined}>
        <Table>
          <TableHeader className={boxed ? "bg-card sticky top-0 z-10" : undefined}>
            <TableRow>
              <TableHead>{firstColumn ?? x.sourceTerm}</TableHead>
              <TableHead>{x.sourceViews}</TableHead>
              <TableHead>{x.sourceHours}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.label}>
                <TableCell className="max-w-[320px] min-w-[200px] whitespace-normal">
                  {r.title && VIDEO_ID_RE.test(r.label) ? (
                    <div className="flex items-center gap-2">
                      <VideoThumb id={r.label} title={r.title} thumbnail={r.thumbnail} className="w-16" />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold">{r.title}</p>
                        {r.channelTitle ? (
                          <p className="text-muted-foreground mt-0.5 text-[10px]">{r.channelTitle}</p>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold">{r.title ?? r.label}</span>
                  )}
                </TableCell>
                <TableCell className="tabular-nums">{fmtNumber(r.views, lang)}</TableCell>
                <TableCell className="tabular-nums">{fmtNumber(r.hours, lang, 1)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {boxed ? (
        <p className="text-muted-foreground text-[10px]">{fill(x.sourceScrollHint, { n: fmtNumber(rows.length, lang) })}</p>
      ) : null}
    </div>
  );
}

/** Retention curve + per-video search terms, with a picker that refetches one video at a time. */
export function VideoInsightPanel({
  initial,
  videos,
  mock,
  showLists = true,
}: {
  initial: VideoInsight | null;
  videos: VideoRow[];
  mock: boolean;
  /** The channel page keeps its own search/related pair, so it turns these two off. */
  showLists?: boolean;
}) {
  const { lang, dark } = usePrefs();
  const x = studioTexts[lang];
  const rtl = lang === "ar";
  const [selected, setSelected] = useState(initial?.video?.id ?? videos[0]?.id ?? "");
  const [data, setData] = useState<VideoInsight | null>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/studio/video?video=${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as VideoInsight & { error?: string; detail?: string };
      if (!res.ok) throw new Error(body.detail || body.error || `HTTP ${res.status}`);
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const pick = (id: string) => {
    setSelected(id);
    if (id !== data?.video?.id) void load(id);
  };

  const retention = data?.retention ?? null;
  const durationSec = retention?.durationSec ?? data?.video?.durationSec ?? 0;

  const labels = useMemo(() => {
    if (!retention) return [];
    return retention.points.map((p) => (durationSec > 0 ? clock(p.ratio * durationSec) : `${Math.round(p.ratio * 100)}%`));
  }, [retention, durationSec]);

  const series = useMemo(() => {
    if (!retention) return [];
    return [
      {
        label: x.retentionYour,
        values: retention.points.map((p) => Math.round(p.audience * 1000) / 10),
        color: "#6366f1",
      },
      {
        label: x.retentionRelative,
        values: retention.points.map((p) => (p.relative === null ? null : Math.round(p.relative * 1000) / 10)),
        color: "#f59e0b",
        dashed: true,
        axis: "y2" as const,
      },
    ];
  }, [retention, x.retentionYour, x.retentionRelative]);

  const pctFmt = useCallback((v: number) => `${fmtNumber(v, lang, 0)}%`, [lang]);

  return (
    <section id="retention" className="space-y-3">
      <SectionHeading icon={Activity} title={x.insightTitle} subtitle={x.insightSubtitle} />
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="video-pick" className="text-xs font-semibold">
              {x.pickVideo}
            </label>
            <select
              id="video-pick"
              value={selected}
              onChange={(e) => pick(e.target.value)}
              className="border-border bg-card focus-visible:ring-brand/40 h-9 max-w-full min-w-0 flex-1 rounded-xl border px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none sm:max-w-md"
            >
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
              {!videos.some((v) => v.id === selected) && selected ? <option value={selected}>{selected}</option> : null}
            </select>
            {loading ? <Badge variant="secondary">{x.loadingVideo}</Badge> : null}
            {mock ? <Badge variant="warning">{x.mockBadge}</Badge> : null}
          </div>
          <p className="text-muted-foreground -mt-2 text-[11px]">{x.insightVideosNote}</p>

          {error ? (
            <p className="flex items-center gap-2 text-xs text-red-500">
              <AlertTriangle className="size-4" /> {fill(x.insightErr, { e: error })}
            </p>
          ) : null}

          {data?.video ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <a
                href={`https://www.youtube.com/watch?v=${data.video.id}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-brand max-w-full truncate font-bold"
              >
                {data.video.title}
              </a>
              <span className="text-muted-foreground tabular-nums">{clock(data.video.durationSec)}</span>
              {retention?.avgPct !== null && retention?.avgPct !== undefined ? (
                <span className="text-muted-foreground">{fill(x.avgWatched, { n: fmtNumber(retention.avgPct, lang, 1) })}</span>
              ) : null}
            </div>
          ) : null}

          {retention ? (
            <>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#6366f1]" /> {x.retentionYour}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded bg-[#f59e0b]" /> {x.retentionRelative}
                </span>
              </div>
              <MultiLineChart
                labels={labels}
                series={series}
                dark={dark}
                rtl={rtl}
                height={280}
                formatValue={(v) => pctFmt(v)}
                formatY={pctFmt}
                formatY2={pctFmt}
                yMax={100}
                y2Max={100}
              />
              <p className="text-muted-foreground text-[11px] leading-relaxed">{x.retentionScaleNote}</p>

              <div className="space-y-2 border-t border-border/60 pt-3">
                <h4 className="flex items-center gap-2 text-xs font-extrabold">
                  <ArrowDownRight className="size-4 text-amber-500" /> {x.dropTitle}
                </h4>
                {retention.drops.length ? (
                  <ul className="grid gap-2 sm:grid-cols-3">
                    {retention.drops.map((d) => (
                      <li key={`${d.ratio}-${d.atSec}`} className="bg-muted/50 rounded-xl px-3 py-2 text-xs">
                        <span className="block font-extrabold tabular-nums">
                          {durationSec > 0 ? fill(x.dropAt, { t: clock(d.atSec) }) : `${Math.round(d.ratio * 100)}%`}
                        </span>
                        <span className="text-muted-foreground block tabular-nums">
                          {fill(x.dropPts, { n: fmtNumber(d.points, lang, 1) })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground text-xs">{x.dropNone}</p>
                )}
              </div>
            </>
          ) : !error && !loading ? (
            <p className="text-muted-foreground text-xs">{x.retentionEmpty}</p>
          ) : null}
        </CardContent>
      </Card>

      {showLists ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold">
                <Search className="text-brand size-4" /> {x.videoSearchTitle}
              </h3>
              <SourceTable rows={data?.search ?? []} empty={x.videoSearchEmpty} lang={lang} scroll />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold">
                <Video className="text-brand size-4" /> {x.videoRelatedTitle}
              </h3>
              <SourceTable rows={data?.related ?? []} empty={x.videoRelatedEmpty} lang={lang} scroll firstColumn={x.sourceVideo} />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </section>
  );
}

/** Channel-wide YouTube search terms and the videos YouTube recommends next to his own. */
export function ChannelSearchCard({ search, related }: { search: SourceDetailRow[]; related: SourceDetailRow[] }) {
  const { lang } = usePrefs();
  const x = studioTexts[lang];
  return (
    <section id="sources" className="grid gap-3 lg:grid-cols-2">
      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold">
              <Search className="text-brand size-4" /> {x.channelSearchTitle}
            </h3>
            <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">{x.channelSearchSubtitle}</p>
          </div>
          <SourceTable rows={search} empty={x.channelSearchEmpty} lang={lang} scroll />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold">
              <Video className="text-brand size-4" /> {x.channelRelatedTitle}
            </h3>
            <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">{x.channelRelatedSubtitle}</p>
          </div>
          <SourceTable rows={related} empty={x.channelSearchEmpty} lang={lang} scroll firstColumn={x.sourceVideo} />
        </CardContent>
      </Card>
    </section>
  );
}

/** Impressions + CTR from the reach report, plus the honest storage and delay notes. */
export function ReachCard({ reach, flag }: { reach: ReachData | null; flag: string | null }) {
  const { lang } = usePrefs();
  const x = studioTexts[lang];
  const flagText =
    flag === "reach_created"
      ? x.reachFlagCreated
      : flag === "reach_failed"
        ? x.reachFlagFailed
        : flag === "mock"
          ? x.reportingFlagMock
          : null;

  return (
    <section id="reach" className="space-y-3">
      <SectionHeading icon={Eye} title={x.reachTitle} />
      <Card>
        <CardContent className="space-y-3 p-4 text-sm sm:p-5">
          <p className="text-muted-foreground text-xs leading-relaxed">{x.reachBody}</p>
          {flagText ? <p className="text-xs font-semibold">{flagText}</p> : null}

          {reach?.state === "error" ? (
            <p className="text-xs" dir="auto">
              {fill(x.reachErr, { e: reach.error ?? "" })}
            </p>
          ) : null}

          {reach?.state === "none" || !reach ? (
            <>
              <p className="text-xs">{x.reachNone}</p>
              <form action="/api/google/reporting" method="post">
                <input type="hidden" name="type" value="reach" />
                <Button size="sm" variant="outline" type="submit">
                  {x.reachCreate}
                </Button>
              </form>
            </>
          ) : null}

          {reach?.state === "waiting" ? <p className="text-xs font-semibold">{x.reachWaiting}</p> : null}

          {reach?.state === "ok" ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="bg-muted/40 rounded-xl p-3">
                  <p className="text-muted-foreground text-[11px] font-semibold">{x.reachImpressions}</p>
                  <p className="text-lg font-extrabold tabular-nums">{fmtNumber(reach.totals.impressions, lang)}</p>
                </div>
                <div className="bg-muted/40 rounded-xl p-3">
                  <p className="text-muted-foreground text-[11px] font-semibold">{x.reachCtr}</p>
                  <p className="text-lg font-extrabold tabular-nums">{fmtNumber(reach.totals.ctr, lang, 2)}%</p>
                </div>
                <div className="bg-muted/40 rounded-xl p-3">
                  <p className="text-muted-foreground flex items-center gap-1 text-[11px] font-semibold">
                    <MousePointerClick className="size-3" /> {x.reachClicks}
                  </p>
                  <p className="text-lg font-extrabold tabular-nums">{fmtNumber(reach.totals.clicks, lang)}</p>
                </div>
              </div>
              <p className="text-muted-foreground text-[11px]">
                {reach.window
                  ? fill(x.reachOk, {
                      n: reach.reports,
                      a: fmtShortDate(reach.window.from, lang),
                      b: fmtShortDate(reach.window.to, lang),
                    })
                  : fill(x.reachOk, { n: reach.reports, a: "—", b: "—" })}
                {reach.cached ? ` · ${x.reachCached}` : ""}
              </p>
              {reach.videos.length ? (
                <div className="space-y-2 border-t border-border/60 pt-3">
                  <h4 className="text-xs font-extrabold">{x.reachVideosTitle}</h4>
                  <div className="max-h-[24rem] overflow-y-auto">
                    <Table>
                      <TableHeader className="bg-card sticky top-0 z-10">
                        <TableRow>
                          <TableHead>{x.vTitle}</TableHead>
                          <TableHead>{x.reachImpressions}</TableHead>
                          <TableHead>{x.reachCtr}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reach.videos.slice(0, 12).map((v) => (
                          <TableRow key={v.id}>
                            <TableCell className="max-w-[260px] min-w-[160px] whitespace-normal text-xs font-semibold">
                              <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="hover:text-brand">
                                {v.title}
                              </a>
                            </TableCell>
                            <TableCell className="tabular-nums">{fmtNumber(v.impressions, lang)}</TableCell>
                            <TableCell className="tabular-nums">{fmtNumber(v.ctr, lang, 2)}%</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          <div className="space-y-1 border-t border-border/60 pt-2 text-[11px] leading-relaxed">
            <p className="text-muted-foreground">{x.reachDerived}</p>
            <p className="text-muted-foreground">{x.reachDelay}</p>
            <p className="text-muted-foreground">{x.reachStorage}</p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
