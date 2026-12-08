"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Download, LogIn, RefreshCw, Search, Table2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { VideoThumb } from "@/components/vidiq/score";
import { videoStatsTexts } from "@/components/vidiq/video-stats-texts";
import { fmtCompact, fmtMultiplier, fmtNumber, fmtShortDate } from "@/lib/format";
import type { VideoStatRow, VideoStatsData, VideoStatsTotals } from "@/lib/video-table";

type SortKey =
  | "views"
  | "hours"
  | "avgViewSec"
  | "avgViewPct"
  | "impressions"
  | "ctr"
  | "likes"
  | "comments"
  | "shares"
  | "subsNet"
  | "publishedAt"
  | "durationSec";

const PERIODS = [7, 28, 90, 365] as const;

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

export function VideoStats() {
  const { lang, dark } = usePrefs();
  const x = videoStatsTexts[lang];
  const [days, setDays] = useState<number>(28);
  const [data, setData] = useState<VideoStatsData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "signin" | "setup" | "error">("loading");
  const [error, setError] = useState<string>("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "views", dir: -1 });

  const load = useCallback(async (d: number) => {
    setState("loading");
    setError("");
    try {
      const res = await fetch(`/api/studio/videos?days=${d}`, { cache: "no-store" });
      if (res.status === 401) {
        setState("signin");
        return;
      }
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: VideoStatsData;
        error?: string;
        detail?: string;
      };
      if (!res.ok || !body.ok || !body.data) throw new Error(body.detail || body.error || `HTTP ${res.status}`);
      setData(body.data);
      setState("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load(days);
  }, [days, load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    const filtered = needle ? data.rows.filter((r) => r.title.toLowerCase().includes(needle)) : data.rows;
    const value = (r: VideoStatRow): number | string => {
      if (sort.key === "publishedAt") return r.publishedAt ?? "";
      const v = r[sort.key];
      return typeof v === "number" ? v : v === null ? -1 : Number(v);
    };
    return [...filtered].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (typeof av === "string" || typeof bv === "string") return String(av).localeCompare(String(bv)) * sort.dir;
      return (av - bv) * sort.dir;
    });
  }, [data, query, sort]);

  // How each video stands against its own list (Shorts against Shorts, long against long)
  // and against the last 10 uploads of that same list.
  const ratiosFor = (list: VideoStatRow[]) => {
    const map = new Map<string, { channel: number | null; recent: number | null }>();
    if (list.length === 0) return map;
    const avg = list.reduce((s, r) => s + r.views, 0) / list.length;
    const byDate = [...list].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    for (const r of list) {
      const peers = byDate.filter((x) => x.id !== r.id).slice(0, 10);
      const recentAvg = peers.length >= 3 ? peers.reduce((s, x) => s + x.views, 0) / peers.length : 0;
      map.set(r.id, {
        channel: avg > 0 ? r.views / avg : null,
        recent: recentAvg > 0 ? r.views / recentAvg : null,
      });
    }
    return map;
  };

  // Shorts and long-form are two different games, so they get two lists.
  const groups = useMemo(() => {
    const list = [
      { key: "long", label: x.groupLong, rows: rows.filter((r) => r.kind !== "short") },
      { key: "short", label: x.groupShorts, rows: rows.filter((r) => r.kind === "short") },
    ];
    return list.filter((g) => g.rows.length > 0);
  }, [rows, x.groupLong, x.groupShorts]);

  const totalsFor = (list: VideoStatRow[]): VideoStatsTotals => {
    const sum = (pick: (r: VideoStatRow) => number) => list.reduce((total, r) => total + pick(r), 0);
    const views = sum((r) => r.views);
    const hasImpressions = list.some((r) => r.impressions !== null);
    const impressions = hasImpressions ? sum((r) => r.impressions ?? 0) : null;
    const clicks = sum((r) => ((r.impressions ?? 0) * (r.ctr ?? 0)) / 100);
    const gained = sum((r) => r.subsGained);
    const lost = sum((r) => r.subsLost);
    return {
      videos: list.length,
      views,
      hours: sum((r) => r.hours),
      likes: sum((r) => r.likes),
      comments: sum((r) => r.comments),
      shares: sum((r) => r.shares),
      subsGained: gained,
      subsLost: lost,
      subsNet: gained - lost,
      avgViewSec: views ? sum((r) => r.avgViewSec * r.views) / views : 0,
      avgViewPct: views ? sum((r) => r.avgViewPct * r.views) / views : 0,
      impressions,
      ctr: impressions ? (clicks / impressions) * 100 : null,
    };
  };

  // Arabic counts 3-10 with "أيام" and 11+ with "يوم".
  const daysWord = (n: number) => (lang === "ar" ? (n >= 3 && n <= 10 ? `${n} أيام` : `${n} يوم`) : `${n} days`);

  const periodLabel = (d: number) =>
    d === 7 ? x.d7 : d === 28 ? x.d28 : d === 90 ? x.d90 : x.d365;

  const head = (key: SortKey, label: string, extra = "") => {
    const active = sort.key === key;
    return (
      <TableHead className={`whitespace-nowrap ${extra}`}>
        <button
          type="button"
          onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === -1 ? 1 : -1 }))}
          className={`inline-flex items-center gap-1 ${active ? "text-foreground" : ""}`}
        >
          {label}
          {active ? (
            sort.dir === -1 ? (
              <ArrowDown className="size-3" />
            ) : (
              <ArrowUp className="size-3" />
            )
          ) : null}
        </button>
      </TableHead>
    );
  };

  const exportHref = `/api/export/videos?days=${days}`;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SectionHeading icon={Table2} title={x.title} subtitle={x.subtitle} />
        {data?.mock ? <Badge variant="warning">{x.mockNote}</Badge> : null}
      </div>

      <Card>
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-[11px] font-semibold">{x.period}</span>
            {PERIODS.map((d) => (
              <Button
                key={d}
                size="sm"
                variant={days === d ? "default" : "outline"}
                onClick={() => setDays(d)}
              >
                {periodLabel(d)}
              </Button>
            ))}
            <span className="grow" />
            <Button size="sm" variant="ghost" onClick={() => void load(days)} title={x.refresh}>
              <RefreshCw className="size-3.5" />
              {x.refresh}
            </Button>
            <a href={exportHref} download>
              <Button size="sm" variant="default">
                <Download className="size-3.5" />
                {x.download}
              </Button>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="border-input bg-background flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border px-3 py-2">
              <Search className="text-muted-foreground size-3.5 shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={x.search}
                className="w-full bg-transparent text-xs outline-none"
              />
            </label>
            {data ? (
              <span className="text-muted-foreground text-[11px] font-semibold">
                {fill(x.videosCount, { n: fmtNumber(data.rows.length, lang) })}
              </span>
            ) : null}
          </div>
          <p className="text-muted-foreground text-[11px] leading-relaxed">{x.downloadHint}</p>
        </CardContent>
      </Card>

      {state === "loading" ? (
        <Card>
          <CardContent className="text-muted-foreground p-5 text-xs">{x.loading}</CardContent>
        </Card>
      ) : null}

      {state === "signin" ? (
        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="text-sm font-semibold">{x.signIn}</p>
            <a href="/api/google/login">
              <Button size="sm">
                <LogIn className="size-3.5" />
                {x.signInBtn}
              </Button>
            </a>
          </CardContent>
        </Card>
      ) : null}

      {state === "setup" ? <SetupCard /> : null}

      {state === "error" ? (
        <Card>
          <CardContent className="p-5 text-xs" dir="auto">
            {fill(x.error, { e: error })}
          </CardContent>
        </Card>
      ) : null}

      {state === "ready" && data ? (
        <>
          {data.rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">{x.empty}</p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">{x.noMatch}</p>
          ) : (
            <div className="space-y-3">
              {groups.map((group) => {
                const totals = totalsFor(group.rows);
                const ratios = ratiosFor(group.rows);
                return (
                  <Card key={group.key}>
                    <CardContent className="p-0">
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                        <h3 className="text-xs font-extrabold">{group.label}</h3>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground text-[11px] font-semibold">
                            {fill(x.videosCount, { n: fmtNumber(group.rows.length, lang) })}
                          </span>
                          <a href={`/api/export/videos?days=${days}&kind=${group.key}`} download>
                            <Button size="sm" variant="outline">
                              <Download className="size-3.5" />
                              {x.csv}
                            </Button>
                          </a>
                        </div>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[220px]">{x.colVideo}</TableHead>
                            {head("publishedAt", x.colDate)}
                            {head("durationSec", x.colLen)}
                            {head("views", x.colViews)}
                            <TableHead className="whitespace-nowrap" title={x.cmpHint}>
                              {x.colVsChannel}
                            </TableHead>
                            <TableHead className="whitespace-nowrap" title={x.cmpHintLast}>
                              {x.colVsLast10}
                            </TableHead>
                            {head("hours", x.colHours)}
                            {head("avgViewSec", x.colAvg)}
                            {head("avgViewPct", x.colPct)}
                            {head("impressions", x.colImp)}
                            {head("ctr", x.colCtr)}
                            {head("likes", x.colLikes)}
                            {head("comments", x.colComments)}
                            {head("shares", x.colShares)}
                            {head("subsNet", x.colSubs)}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {group.rows.map((r) => (
                            <TableRow key={r.id}>
                              <TableCell className="min-w-[220px]">
                                <Link href={`/outliers/${r.id}`} className="group flex items-center gap-2" title={x.open}>
                                  <VideoThumb id={r.id} title={r.title} className="w-16" />
                                  <span className="group-hover:text-brand line-clamp-2 text-xs font-semibold">{r.title}</span>
                                </Link>
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-xs tabular-nums">
                                {r.publishedAt ? fmtShortDate(r.publishedAt, lang) : "—"}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtDur(r.durationSec)}</TableCell>
                              <TableCell className="text-xs font-bold tabular-nums">{fmtNumber(r.views, lang)}</TableCell>
                              <TableCell className="text-xs tabular-nums">
                                {(() => {
                                  const ratio = ratios.get(r.id)?.channel;
                                  if (ratio === null || ratio === undefined) return "—";
                                  return (
                                    <span className={ratio >= 1 ? "text-success font-bold" : "text-muted-foreground"}>
                                      {fmtMultiplier(ratio, lang)}
                                    </span>
                                  );
                                })()}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">
                                {(() => {
                                  const ratio = ratios.get(r.id)?.recent;
                                  if (ratio === null || ratio === undefined) return "—";
                                  return (
                                    <span className={ratio >= 1 ? "text-success font-bold" : "text-muted-foreground"}>
                                      {fmtMultiplier(ratio, lang)}
                                    </span>
                                  );
                                })()}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtNumber(r.hours, lang, 1)}</TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtDur(r.avgViewSec)}</TableCell>
                              <TableCell className="text-xs tabular-nums">
                                {r.avgViewPct ? `${fmtNumber(r.avgViewPct, lang, 1)}%` : "—"}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">
                                {r.impressions === null ? (
                                  <span
                                    className="text-muted-foreground"
                                    title={fill(x.impNone, { n: daysWord(data.reach?.days || 7) })}
                                  >
                                    —
                                  </span>
                                ) : (
                                  fmtCompact(r.impressions, lang)
                                )}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">
                                {r.ctr === null ? "—" : `${fmtNumber(r.ctr, lang, 1)}%`}
                              </TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtNumber(r.likes, lang)}</TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtNumber(r.comments, lang)}</TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtNumber(r.shares, lang)}</TableCell>
                              <TableCell className="text-xs tabular-nums">{fmtNumber(r.subsNet, lang)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <tfoot>
                          <TableRow className="bg-muted/40 font-extrabold">
                            <TableCell className="text-xs">
                              {x.total}
                              <span className="text-muted-foreground ms-2 font-semibold">
                                {fill(x.videosCount, { n: fmtNumber(totals.videos, lang) })}
                              </span>
                            </TableCell>
                            <TableCell />
                            <TableCell />
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.views, lang)}</TableCell>
                            <TableCell />
                            <TableCell />
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.hours, lang, 1)}</TableCell>
                            <TableCell className="text-xs tabular-nums">{fmtDur(totals.avgViewSec)}</TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {totals.avgViewPct ? `${fmtNumber(totals.avgViewPct, lang, 1)}%` : "—"}
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {totals.impressions === null ? "—" : fmtCompact(totals.impressions, lang)}
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {totals.ctr === null ? "—" : `${fmtNumber(totals.ctr, lang, 1)}%`}
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.likes, lang)}</TableCell>
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.comments, lang)}</TableCell>
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.shares, lang)}</TableCell>
                            <TableCell className="text-xs tabular-nums">{fmtNumber(totals.subsNet, lang)}</TableCell>
                          </TableRow>
                        </tfoot>
                      </Table>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          <div className="space-y-1">
            <p className="text-muted-foreground text-[11px] leading-relaxed">
              {data.reach?.state === "ok"
                ? fill(x.reachNote, {
                    n: daysWord(data.reach.days),
                    start: data.period.start,
                    end: data.period.end,
                  })
                : data.reach?.state === "creating"
                  ? x.reachCreating
                  : data.reach?.state === "waiting"
                    ? x.reachWaiting
                    : data.reach?.state === "error"
                      ? fill(x.reachError, { e: data.reach.error ?? "" })
                      : x.reachNone}
            </p>
            {data.kindSource === "duration" ? (
              <p className="text-muted-foreground text-[11px] leading-relaxed">{x.kindByDuration}</p>
            ) : null}
            <p className="text-muted-foreground text-[11px] leading-relaxed">{x.missingNote}</p>
            <p className="text-muted-foreground text-[11px] leading-relaxed">{x.honest}</p>
            {data.warnings.length ? (
              <p className="text-muted-foreground text-[11px]" dir="auto">
                {data.warnings.slice(0, 3).join(" · ")}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
