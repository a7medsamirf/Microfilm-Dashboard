"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronUp, Copy, Download, RefreshCw, Search, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, ScorePill, VideoThumb } from "@/components/vidiq/score";
import { GradeRow } from "@/components/vidiq/grade";
import { SearchScorePanel } from "@/components/vidiq/search-score";
import { inQueryLang } from "@/lib/query-lang";
import { CoverBadge, fill, ownTexts } from "@/components/vidiq/own-badge";
import { useArchive } from "@/components/vidiq/use-archive";
import { AddToPipeline } from "@/components/vidiq/add-to-pipeline";
import type { ArchiveHit } from "@/lib/archive";
import type { FilmTopResult, FilmTopRow } from "@/lib/film-top";
import { buildFilmTopExport, filmExportFileName, filmTopExportText } from "@/lib/film-top-export";
import { buildKeywordExport, keywordExportFileName, keywordExportText } from "@/lib/keyword-export";
import type { FilmField } from "@/lib/film-match";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtCompact, fmtNumber } from "@/lib/format";
import {
  median,
  type KeywordAnalysis,
  type KeywordLanguage,
  type KeywordVideo,
  type OwnKeywordMatch,
  type TagStat,
} from "@/lib/vidiq";

/**
 * The keyword page holds two tools on the same screen: the keyword analysis it always had,
 * and the film lookup (the five biggest videos about one film, long-form and Shorts apart).
 * A mode switch keeps them from fighting over the same form.
 */
export function KeywordsTool({ configured, suggestions }: { configured: boolean; suggestions: string[] }) {
  const { t } = usePrefs();
  const [mode, setMode] = useState<"analysis" | "film">("analysis");
  return (
    <div className="space-y-4">
      <SectionHeading icon={Search} title={t("kw.title")} subtitle={t("kw.subtitle")} />
      <Tabs value={mode} onValueChange={(value) => setMode(value === "film" ? "film" : "analysis")}>
        <TabsList>
          <TabsTrigger value="analysis">{t("kw.mode.analysis")}</TabsTrigger>
          <TabsTrigger value="film">{t("kw.mode.film")}</TabsTrigger>
        </TabsList>
      </Tabs>
      {/* Both tools stay mounted and the inactive one is hidden: a result he already has
          survives a switch to the other tab, and switching back shows it again without a
          second search. Only a new search replaces it. */}
      <div className={mode === "analysis" ? "" : "hidden"}>
        <KeywordAnalysis configured={configured} suggestions={suggestions} />
      </div>
      <div className={mode === "film" ? "" : "hidden"}>
        <FilmTop configured={configured} />
      </div>
    </div>
  );
}

function KeywordAnalysis({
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
  const [cacheInfo, setCacheInfo] = useState<{
    cached: boolean;
    source: string;
    savedAt?: string;
    ttlHours?: number;
    persistent?: boolean;
    searchesToday?: number;
    dailyLimit?: number;
  } | null>(null);
  const [missingKey, setMissingKey] = useState(!configured);
  const [analysis, setAnalysis] = useState<KeywordAnalysis | null>(null);
  // His own uploads, so every result can say "عندك" or "جديد" before he starts work.
  const { cover, unknown: archiveUnknown } = useArchive();
  const [freshOnly, setFreshOnly] = useState(false);
  // Which language the lists show. Starts on the language he typed in, and the toggle
  // brings the other results back: nothing is ever removed from the answer.
  const [allLangs, setAllLangs] = useState(false);

  async function run(query: string) {
    const value = query.trim();
    if (!value || loading) return;
    setQ(value);
    setLoading(true);
    setError(null);
    setOwn(null);
    setResetsAt(null);
    setCacheInfo(null);
    try {
      const res = await fetch(`/api/youtube/keyword?q=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = (await res.json()) as {
        configured?: boolean;
        analysis?: KeywordAnalysis;
        error?: { code: string; message?: string; reason?: string };
        own?: OwnKeywordMatch | null;
        quota?: { exhausted: boolean; resetsAt: string | null; searchesToday?: number; dailyLimit?: number };
        cached?: boolean;
        cache?: string;
        savedAt?: string;
        ttlHours?: number;
        persistent?: boolean;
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
        setCacheInfo(
          json.quota?.searchesToday || json.quota?.dailyLimit
            ? {
                cached: false,
                source: "",
                searchesToday: json.quota?.searchesToday,
                dailyLimit: json.quota?.dailyLimit,
              }
            : null,
        );
        return;
      }
      if (!res.ok || !json.analysis) throw new Error("bad");
      setAnalysis(json.analysis);
      setCacheInfo({
        cached: Boolean(json.cached),
        source: json.cache ?? "",
        savedAt: json.savedAt,
        ttlHours: json.ttlHours,
        persistent: json.persistent,
        searchesToday: json.quota?.searchesToday,
        dailyLimit: json.quota?.dailyLimit,
      });
    } catch (e) {
      setError({ code: "network", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setLoading(false);
    }
  }

  const shown = useMemo(() => {
    if (!analysis) return [];
    if (allLangs || analysis.language.query === "none") return analysis.videos;
    return analysis.videos.filter((video) => inQueryLang(analysis.language.query, video.script));
  }, [analysis, allLangs]);

  const trendKey =
    analysis?.trend === "rising" ? "kw.trend.rising" : analysis?.trend === "falling" ? "kw.trend.falling" : "kw.trend.steady";

  return (
    <div className="space-y-4">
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
        {suggestions.map((s) => {
          const hit = cover(s);
          return (
            <button
              key={s}
              onClick={() => void run(s)}
              title={
                hit
                  ? fill(ownTexts[lang].haveTitle, {
                      title: hit.video.title,
                      views: fmtCompact(hit.video.views, lang),
                    })
                  : undefined
              }
              className="bg-muted hover:bg-brand/12 hover:text-brand inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
            >
              {hit ? <Check className="text-success size-3" /> : null}
              {s}
            </button>
          );
        })}
      </div>

      {missingKey ? <SetupCard /> : null}
      {error ? <KeywordError
        error={error}
        resetsAt={resetsAt}
        limit={cacheInfo?.dailyLimit}
        onRetry={() => void run(q)}
        retrying={loading}
      /> : null}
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
              <div className="space-y-2">
                <GradeRow label={t("kw.demand")} value={analysis.demand} />
                <GradeRow label={t("kw.competition")} value={analysis.competition} />
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="text-muted-foreground text-[11px] font-semibold">
              {analysis.results} {t("kw.results")}
            </p>
            <CoverBadge hit={cover(analysis.query)} unknown={archiveUnknown} />
            <button
              type="button"
              onClick={() => setFreshOnly((v) => !v)}
              aria-pressed={freshOnly}
              className={
                freshOnly
                  ? "border-brand bg-brand/12 text-brand rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
                  : "border-border text-muted-foreground hover:text-foreground rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
              }
            >
              {freshOnly ? ownTexts[lang].freshOnlyOn : ownTexts[lang].freshOnly}
            </button>
            <AddToPipeline query={analysis.query} demand={analysis.demand} />
            {cacheInfo ? <CacheLine info={cacheInfo} /> : null}
          </div>

          <LanguageLine
            language={analysis.language}
            total={analysis.results}
            allLangs={allLangs}
            onToggle={() => setAllLangs((v) => !v)}
          />

          {analysis.search ? (
            <SearchScorePanel score={allLangs ? analysis.search?.all : analysis.search?.primary} />
          ) : null}

          {analysis.tags.length ? (
            <TagPanel
              icon="tags"
              title={t("kw.tagsTitle")}
              hint={t("kw.tagsHint", { n: analysis.results })}
              stats={analysis.tags}
              copyLabel={t("kw.copyAll")}
            />
          ) : null}

          {analysis.hashtags.length ? (
            <TagPanel
              icon="hash"
              title={t("kw.hashtagsTitle")}
              hint={t("kw.hashtagsHint")}
              stats={analysis.hashtags}
              copyLabel={t("kw.copyAll")}
            />
          ) : null}

          <ResultsTabs
            analysis={analysis}
            videos={shown}
            cover={cover}
            unknown={archiveUnknown}
            freshOnly={freshOnly}
            onShowAll={() => setFreshOnly(false)}
          />
        </div>
      ) : null}
    </div>
  );
}

/** One line telling him whether this answer was saved, and whether it survives a restart. */
function CacheLine({
  info,
}: {
  info: {
    cached: boolean;
    source: string;
    savedAt?: string;
    ttlHours?: number;
    persistent?: boolean;
    searchesToday?: number;
    dailyLimit?: number;
  };
}) {
  const { t, lang } = usePrefs();
  const saved = info.savedAt
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(info.savedAt))
    : null;

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge variant={info.cached ? "success" : "outline"} className="gap-1 text-[10px]">
        {info.cached ? t("kw.cacheHit", { t: saved ?? "" }) : t("kw.cacheNew", { h: info.ttlHours ?? 24 })}
      </Badge>
      {info.searchesToday && info.dailyLimit ? (
        <span className="text-muted-foreground text-[10px]" dir="auto">
          {t("kw.searchesToday", { n: info.searchesToday, m: info.dailyLimit })}
        </span>
      ) : null}
      {info.persistent === false ? <span className="text-warning text-[10px]">{t("kw.cacheMemory")}</span> : null}
    </span>
  );
}

/**
 * Copy-to-clipboard with a short "copied" confirmation. The clipboard API can
 * be blocked or slow, so the fallback runs and the confirmation always shows.
 */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (value: string, key: string) => {
    if (!value.trim()) return;
    let done = false;
    try {
      if (navigator.clipboard?.writeText) {
        await Promise.race([
          navigator.clipboard.writeText(value),
          new Promise((_, reject) => window.setTimeout(() => reject(new Error("clipboard timeout")), 800)),
        ]);
        done = true;
      }
    } catch {
      done = false;
    }
    if (!done) {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {}
      document.body.removeChild(area);
    }
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1800);
  };
  return { copied, copy };
}

/** Top tags or hashtags across the results, each with its share of the result set. */
function TagPanel({
  icon,
  title,
  hint,
  stats,
  copyLabel,
}: {
  icon: "tags" | "hash";
  title: string;
  hint: string;
  stats: TagStat[];
  copyLabel: string;
}) {
  const { lang, t } = usePrefs();
  const { copied, copy } = useCopy();
  const all = stats.map((s) => s.tag).join(", ");

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-extrabold">
            <span className="bg-brand/12 text-brand grid size-7 place-items-center rounded-lg text-xs font-extrabold">
              {icon === "tags" ? "#" : "@"}
            </span>
            {title}
          </p>
          <Button size="sm" variant="outline" data-testid="copy-all" onClick={() => void copy(all, "all")}>
            {copied === "all" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied === "all" ? t("kw.copied") : copyLabel}
          </Button>
        </div>
        <p className="text-muted-foreground text-[11px] leading-relaxed">{hint}</p>
        <div className="flex flex-wrap gap-1.5">
          {stats.map((stat) => (
            <button
              key={stat.tag}
              type="button"
              data-testid="tag-chip"
              onClick={() => void copy(stat.tag, stat.tag)}
              title={t("kw.copyOne")}
              className="bg-muted hover:border-brand/40 hover:bg-brand/10 group flex items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-[11px] transition-colors"
            >
              <span className="font-semibold" dir="auto">
                {stat.tag}
              </span>
              <span className="text-muted-foreground tabular-nums" dir="ltr">
                {Math.round(stat.share * 100)}%
              </span>
              <span className="text-muted-foreground/70 tabular-nums" dir="ltr">
                ({fmtNumber(stat.count, lang)})
              </span>
              {copied === stat.tag ? <Check className="text-success size-3" /> : null}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** How many rows the screen draws per list. The download is not cut to it. */
const RESULT_PAGE = 20;

/** One ranking video: thumbnail, numbers, tags, hashtags, topics and copy buttons. */
/**
 * Long-form and Shorts as two separate lists. Each tab carries its own count and its own
 * totals, and the list under it holds only that kind, so nothing is mixed.
 */
function ResultsTabs({
  analysis,
  videos,
  cover,
  unknown,
  freshOnly,
  onShowAll,
}: {
  /** The whole answer, which the download carries. `videos` is the part the screen draws. */
  analysis: KeywordAnalysis;
  videos: KeywordVideo[];
  cover: (title: string, tags?: string[]) => ArchiveHit | null;
  unknown: boolean;
  freshOnly: boolean;
  onShowAll: () => void;
}) {
  const { lang, t } = usePrefs();
  const text = ownTexts[lang];
  const [tab, setTab] = useState<"long" | "short">("long");
  // One pass over the results, so the badge on a row and the "جديد بس" count agree.
  const hits = useMemo(() => {
    const map = new Map<string, ArchiveHit | null>();
    for (const video of videos) map.set(video.id, cover(video.title, video.tags));
    return map;
  }, [videos, cover]);
  const covered = videos.filter((v) => hits.get(v.id)).length;
  const shown = freshOnly ? videos.filter((v) => !hits.get(v.id)) : videos;
  const longs = shown.filter((v) => v.kind !== "short");
  const shorts = shown.filter((v) => v.kind === "short");
  const list = tab === "long" ? longs : shorts;
  const totals = (rows: KeywordVideo[]) =>
    t("kw.tabTotals", {
      n: fmtNumber(rows.length, lang),
      v: fmtCompact(median(rows.map((v) => v.views)), lang),
      d: fmtCompact(median(rows.map((v) => v.viewsPerDay)), lang),
    });

  /**
   * The whole answer as one file: the query, the numbers above, the language tally, the search
   * scores when the route computed them, the tags and hashtags, and every result the search
   * returned with every field the app holds. The screen draws twenty rows per tab and keeps the
   * other languages behind a toggle, so the file is the only place where all of it sits together.
   */
  function downloadJson() {
    // The same split the export makes, so the note inside the file and its rows agree.
    const longs = analysis.videos.filter((v) => v.kind !== "short").length;
    const shorts = analysis.videos.length - longs;
    const payload = buildKeywordExport(analysis, {
      summaryLines: [
        `${analysis.results} ${t("kw.results")}`,
        t("kw.lang.showing", {
          n: fmtNumber(analysis.language.matched, lang),
          m: fmtNumber(analysis.results, lang),
        }),
      ],
      notes: [
        t("kw.exportNoteFrom", { n: fmtNumber(analysis.results, lang) }),
        t("kw.exportNoteRows", {
          rows: fmtNumber(analysis.videos.length, lang),
          long: fmtNumber(longs, lang),
          short: fmtNumber(shorts, lang),
        }),
        t("kw.exportNoteAll", { shown: fmtNumber(RESULT_PAGE, lang) }),
      ],
    });
    const blob = new Blob([keywordExportText(payload)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = keywordExportFileName(analysis.query);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // The browser reads the blob after the click returns: revoking in the same tick can cut it off.
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={tab} onValueChange={(v) => setTab(v === "short" ? "short" : "long")}>
            <TabsList>
              <TabsTrigger value="long">
                {t("kw.tabLong")} ({fmtNumber(longs.length, lang)})
              </TabsTrigger>
              <TabsTrigger value="short">
                {t("kw.tabShorts")} ({fmtNumber(shorts.length, lang)})
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {/* Sits with the two lists it exports: one file with both of them, every field. */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={downloadJson}
            title={t("kw.exportTitle")}
            aria-label={t("kw.exportTitle")}
          >
            <Download className="size-3.5" />
            {t("kw.export")}
          </Button>
        </div>
        <p className="text-muted-foreground text-[11px] font-semibold">{totals(list)}</p>
      </div>

      {analysis.kindSource === "duration" ? <HonestNote textKey="kw.kindByDuration" /> : null}

      {freshOnly && covered > 0 ? (
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] font-semibold">
          {fill(text.hidden, { n: fmtNumber(covered, lang) })}
        </p>
      ) : null}

      {list.length ? (
        <div className="space-y-3">
          {list.slice(0, RESULT_PAGE).map((video) => (
            <ResultCard key={video.id} video={video} hit={hits.get(video.id) ?? null} unknown={unknown} />
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-xs">
          {freshOnly && covered > 0 ? text.freshEmpty : tab === "long" ? t("kw.tabEmptyLong") : t("kw.tabEmptyShort")}
          {freshOnly && covered > 0 ? (
            <button type="button" onClick={onShowAll} className="text-brand ms-2 font-bold">
              {text.showAll}
            </button>
          ) : null}
        </p>
      )}
    </div>
  );
}

function ResultCard({
  video,
  hit,
  unknown,
  badge,
}: {
  video: KeywordVideo;
  hit: ArchiveHit | null;
  unknown: boolean;
  /** An extra chip for a card that needs to say why it is here (the film lookup does). */
  badge?: ReactNode;
}) {
  const { lang, t } = usePrefs();
  const { copied, copy } = useCopy();
  const [open, setOpen] = useState(false);
  const tags = video.tags ?? [];
  const shownTags = open ? tags : tags.slice(0, 6);

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:p-4">
        <div className="relative w-full shrink-0 sm:w-40">
          <a
            href={`https://www.youtube.com/watch?v=${video.id}`}
            target="_blank"
            rel="noreferrer"
            className="block"
          >
            <VideoThumb id={video.id} title={video.title} thumbnail={video.thumbnail} />
          </a>
          {/* Goes through /api/thumbnail: a download attribute is ignored across origins. */}
          <a
            href={`/api/thumbnail?id=${encodeURIComponent(video.id)}&title=${encodeURIComponent(video.title)}`}
            className="absolute bottom-1.5 start-1.5 inline-flex items-center gap-1 rounded-lg bg-black/70 px-1.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm transition-colors hover:bg-black/85"
            title={t("kw.saveThumb")}
            aria-label={t("kw.saveThumb")}
          >
            <Download className="size-3" />
            {t("kw.saveThumbShort")}
          </a>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <a
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noreferrer"
                className="hover:text-brand block text-xs font-extrabold sm:text-sm"
                dir="auto"
              >
                {video.title}
              </a>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <CoverBadge hit={hit} unknown={unknown} />
                {badge}
                <span className="text-muted-foreground truncate text-[11px]" dir="auto">
                  {video.channelTitle} · {video.subs === null ? "—" : fmtCompact(video.subs, lang)} {t("kw.table.subs")}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 gap-4 text-end">
              <div>
                <p className="text-xs font-extrabold tabular-nums">{fmtCompact(video.views, lang)}</p>
                <p className="text-muted-foreground text-[10px]">{t("kw.table.views")}</p>
              </div>
              <div>
                <p className="text-xs font-bold tabular-nums">{fmtNumber(video.viewsPerDay, lang)}</p>
                <p className="text-muted-foreground text-[10px]">{t("kw.table.vpd")}</p>
              </div>
            </div>
          </div>

          {tags.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-[10px] font-bold">{t("kw.tags")}</span>
              {shownTags.map((tag) => (
                <span
                  key={tag}
                  className="bg-muted rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  dir="auto"
                >
                  {tag}
                </span>
              ))}
              {tags.length > 6 ? (
                <button
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  className="text-brand inline-flex items-center gap-0.5 text-[10px] font-bold"
                >
                  {open ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                  {open ? t("kw.less") : t("kw.more", { n: tags.length - 6 })}
                </button>
              ) : null}
            </div>
          ) : (
            <p className="text-muted-foreground text-[10px]">{t("kw.noTags")}</p>
          )}

          {/* Each copy button stands on its own: a video can carry a description without
              tags, and the description is what he pastes into his own upload. */}
          {tags.length || video.hashtags.length || video.description ? (
            <div className="flex flex-wrap gap-1.5">
              {tags.length ? (
                <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px]" onClick={() => void copy(tags.join(", "), "tags")}>
                  {copied === "tags" ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied === "tags" ? t("kw.copied") : t("kw.copyTags")}
                </Button>
              ) : null}
              {video.hashtags.length ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[10px]"
                  onClick={() => void copy(video.hashtags.join(" "), "hash")}
                >
                  {copied === "hash" ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied === "hash" ? t("kw.copied") : t("kw.copyHashtags")}
                </Button>
              ) : null}
              {video.description ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[10px]"
                  onClick={() => void copy(video.description ?? "", "desc")}
                >
                  {copied === "desc" ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied === "desc" ? t("kw.copied") : t("kw.copyDesc")}
                </Button>
              ) : null}
            </div>
          ) : null}

          {video.hashtags.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-[10px] font-bold">{t("kw.hashtags")}</span>
              {video.hashtags.map((tag) => (
                <span key={tag} className="text-brand bg-brand/10 rounded-md px-1.5 py-0.5 text-[10px] font-semibold" dir="auto">
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          {video.topics.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-[10px] font-bold">{t("kw.topics")}</span>
              {video.topics.map((topic) => (
                <span key={topic} className="border-border rounded-md border px-1.5 py-0.5 text-[10px] font-semibold">
                  {topic}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function KeywordError({
  error,
  resetsAt,
  limit,
  onRetry,
  retrying,
}: {
  error: { code: string; message?: string; reason?: string };
  resetsAt: string | null;
  /** Our daily search budget, for the budget message. */
  limit?: number;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { t, lang } = usePrefs();
  // A used-up quota is the day's, not a failure of the search: it gets the plain message and
  // the reset time, without Google's own sentence in front of him.
  const quotaGone = error.code === "quota" || error.code === "budget";
  const cause =
    error.code === "budget"
      ? t("kw.err.budget", { n: limit ?? 80 })
      : error.code === "quota"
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
  // Always in Cairo time, whatever the device is set to: the quota resets at midnight
  // Pacific, which is 10:00 here, and that is the fact he needs.
  const resetText = resetsAt
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
        timeZone: "Africa/Cairo",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(resetsAt))
    : null;

  return (
    <Card className="border-red-500/30 bg-red-500/5">
      <CardContent className="space-y-2 p-4 text-sm">
        <p className="flex items-center gap-2 font-extrabold">
          <AlertTriangle className="size-4 text-red-500" /> {t(quotaGone ? "kw.err.quotaTitle" : "kw.errTitle")}
        </p>
        <p className="text-xs leading-relaxed">{cause}</p>
        {error.code === "quota" && resetText ? (
          <p className="text-xs font-semibold">{t("kw.errReset", { t: resetText })}</p>
        ) : null}
        {error.message && !quotaGone ? (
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
                  <VideoThumb id={row.id} title={row.title} thumbnail={row.thumbnail} className="w-20" />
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

/* ------------------------------------------------------------ film lookup */

/**
 * "What are the five biggest videos about this film?" — his query plus the film's Arabic
 * spelling, every answer merged and matched on the title, the description and the tags.
 * Long-form and Shorts are separate lists with their own top five, long-form first, and
 * every list is ordered by views, highest first, because that is how the rest of this page
 * already splits them. Each row is the same card the word analysis shows, so the copy
 * buttons, the hashtag and tag chips and the YouTube topic line are all there.
 */
function FilmTop({ configured }: { configured: boolean }) {
  const { t } = usePrefs();
  // The same archive the analysis tab uses, so a film row can say "عندك" or "جديد".
  const { cover, unknown: archiveUnknown } = useArchive();
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FilmTopResult | null>(null);
  const [error, setError] = useState<{ code: string; message?: string; reason?: string } | null>(null);
  const [missingKey, setMissingKey] = useState(!configured);
  const [resetsAt, setResetsAt] = useState<string | null>(null);
  const [info, setInfo] = useState<{
    cached: boolean;
    source: string;
    savedAt?: string;
    ttlHours?: number;
    persistent?: boolean;
    searchesToday?: number;
    dailyLimit?: number;
  } | null>(null);

  async function run(value: string) {
    const query = value.trim();
    if (!query || loading) return;
    setQ(query);
    setLoading(true);
    setError(null);
    setResult(null);
    setInfo(null);
    setResetsAt(null);
    try {
      const res = await fetch(`/api/youtube/film-top?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      const json = (await res.json()) as {
        configured?: boolean;
        result?: FilmTopResult;
        error?: { code: string; message?: string; reason?: string };
        quota?: { exhausted: boolean; resetsAt: string | null; searchesToday?: number; dailyLimit?: number };
        cached?: boolean;
        cache?: string;
        savedAt?: string;
        ttlHours?: number;
      };
      if (json.configured === false) {
        setMissingKey(true);
        return;
      }
      if (json.error) {
        setError(json.error);
        setResetsAt(json.quota?.resetsAt ?? null);
        return;
      }
      if (!res.ok || !json.result) throw new Error("bad");
      setResult(json.result);
      setInfo({
        cached: Boolean(json.cached),
        source: json.cache ?? "",
        savedAt: json.savedAt,
        ttlHours: json.ttlHours,
        searchesToday: json.quota?.searchesToday,
        dailyLimit: json.quota?.dailyLimit,
      });
    } catch (e) {
      setError({ code: "network", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <HonestNote textKey="kw.film.honest" />
      {missingKey ? <SetupCard /> : null}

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
          placeholder={t("kw.film.placeholder")}
          className="bg-card border-border/80 focus:border-brand min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
        />
        <Button type="submit" disabled={loading || !q.trim()}>
          <Search className="size-3.5" />
          {loading ? t("kw.film.loading") : t("kw.film.button")}
        </Button>
      </form>

      {error ? (
        <KeywordError
          error={error}
          resetsAt={resetsAt}
          limit={info?.dailyLimit}
          onRetry={() => void run(q)}
          retrying={loading}
        />
      ) : null}

      {!result && !error && !missingKey ? (
        <p className="text-muted-foreground py-8 text-center text-xs">{t("kw.film.intro")}</p>
      ) : null}

      {result ? (
        <div className="space-y-3">
          {info ? <CacheLine info={info} /> : null}
          <FilmTopLists
            result={result}
            cover={cover}
            unknown={archiveUnknown}
            cached={info?.cached}
            ttlHours={info?.ttlHours}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Which field carried the film's name, so a row that matched outside the title says so. */
function FilmFieldBadge({ field }: { field: FilmField }) {
  const { t } = usePrefs();
  return (
    <span className="border-border text-muted-foreground rounded-md border px-1.5 py-0.5 text-[10px] font-semibold">
      {t(field === "title" ? "kw.film.field.title" : field === "description" ? "kw.film.field.description" : "kw.film.field.tags")}
    </span>
  );
}

/** The two lists, each with its own count, its own top five and its own empty line. */
function FilmTopLists({
  result,
  cover,
  unknown,
  cached,
  ttlHours,
}: {
  result: FilmTopResult;
  cover: (title: string, tags?: string[]) => ArchiveHit | null;
  unknown: boolean;
  /** The answer came from the week-long cache instead of a fresh search. */
  cached?: boolean;
  ttlHours?: number;
}) {
  const { t, lang } = usePrefs();
  const [tab, setTab] = useState<"long" | "short">("long");
  /** The other-language rows: behind one button, off until he asks for them. */
  const [otherOpen, setOtherOpen] = useState(false);
  const list = tab === "long" ? result.long : result.short;
  // The extra spellings that were searched, without his own query.
  const extra = result.queries.slice(1);

  /**
   * The whole answer as one file: both lists with every field, the query and the spellings
   * that were searched, the numbers the summary lines are built from, and the lines
   * themselves. The route cuts each list to five before it answers, so the file says how
   * many videos the search actually matched instead of passing ten rows off as the lot.
   */
  function downloadJson() {
    // Every row the file carries, all three blocks, so the note and the file agree.
    const longs = result.long.length + result.arabicName.long.length + result.other.long.length;
    const shorts = result.short.length + result.arabicName.short.length + result.other.short.length;
    const rows = longs + shorts;
    const payload = buildFilmTopExport(result, {
      summaryLines: [
        t("kw.film.result", { n: fmtNumber(result.matched, lang), q: result.query }),
        ...(extra.length ? [t("kw.film.queries", { q: extra.join(" · ") })] : []),
        ...(result.matched > 0
          ? [
              t("kw.film.matchedBy", {
                t: fmtNumber(result.matchedBy.title, lang),
                d: fmtNumber(result.matchedBy.description, lang),
                g: fmtNumber(result.matchedBy.tags, lang),
              }),
            ]
          : [t("kw.film.none")]),
        ...(result.matched > 0 && result.matched < 5
          ? [t("kw.film.fewer", { n: fmtNumber(result.matched, lang), m: fmtNumber(result.unique, lang) })]
          : []),
        ...(result.withoutName > 0 ? [t("kw.film.dropped", { n: fmtNumber(result.withoutName, lang) })] : []),
        ...(result.arabicName.total > 0
          ? [t("kw.film.arabicNamesCount", { n: fmtNumber(result.arabicName.total, lang) })]
          : []),
        ...(result.other.total > 0 ? [t("kw.film.otherCount", { n: fmtNumber(result.other.total, lang) })] : []),
      ],
      notes: [
        t("kw.film.exportNoteRows", {
          rows,
          long: fmtNumber(longs, lang),
          short: fmtNumber(shorts, lang),
        }),
        result.matched === 0
          ? t("kw.film.none")
          : result.matched > rows
            ? t("kw.film.exportNoteTop", { found: fmtNumber(result.matched, lang), top: 5 })
            : t("kw.film.exportNoteAll"),
      ],
    });
    const blob = new Blob([filmTopExportText(payload)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filmExportFileName(result.query);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // The browser reads the blob after the click returns: revoking in the same tick can cut it off.
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
        {t("kw.film.result", { n: fmtNumber(result.matched, lang), q: result.query })}
      </p>

      {extra.length ? (
        <p className="text-muted-foreground text-[11px]">{t("kw.film.queries", { q: extra.join(" · ") })}</p>
      ) : null}

      {result.matched > 0 ? (
        <p className="text-muted-foreground text-[11px]">
          {t("kw.film.matchedBy", {
            t: fmtNumber(result.matchedBy.title, lang),
            d: fmtNumber(result.matchedBy.description, lang),
            g: fmtNumber(result.matchedBy.tags, lang),
          })}
        </p>
      ) : null}

      {result.matched > 0 && result.matched < 5 ? (
        <p className="text-warning text-[11px] font-semibold">
          {t("kw.film.fewer", { n: fmtNumber(result.matched, lang), m: fmtNumber(result.unique, lang) })}
        </p>
      ) : null}

      {result.matched === 0 ? <p className="text-danger text-xs font-semibold">{t("kw.film.none")}</p> : null}

      {result.withoutName > 0 ? (
        <p className="text-muted-foreground text-[11px]">
          {t("kw.film.dropped", { n: fmtNumber(result.withoutName, lang) })}
        </p>
      ) : null}

      {result.kindSource === "duration" ? <HonestNote textKey="kw.kindByDuration" /> : null}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={tab} onValueChange={(value) => setTab(value === "short" ? "short" : "long")}>
            <TabsList>
              <TabsTrigger value="long">
                {t("kw.film.long")} ({fmtNumber(result.long.length, lang)})
              </TabsTrigger>
              <TabsTrigger value="short">
                {t("kw.film.short")} ({fmtNumber(result.short.length, lang)})
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {/* Sits with the two lists it exports: one file with both of them, every field. */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={downloadJson}
            title={t("kw.film.exportTitle")}
            aria-label={t("kw.film.exportTitle")}
          >
            <Download className="size-3.5" />
            {t("kw.film.export")}
          </Button>
        </div>
        <p className="text-muted-foreground text-[11px] font-semibold">
          {cached && ttlHours
            ? t("kw.film.cached", { d: fmtNumber(Math.round(ttlHours / 24), lang) })
            : t("kw.film.source")}
        </p>
      </div>

      {list.length ? (
        <div className="space-y-3">
          {list.map((row) => (
            <ResultCard
              key={row.id}
              video={row}
              hit={cover(row.title, row.tags)}
              unknown={unknown}
              badge={<FilmRowBadges row={row} />}
            />
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-xs">
          {t("kw.film.tabNone")}
        </p>
      )}

      {/* The Arabic-name expansion of a Latin search: its own block, collapsed, and never
          mixed into the lists above. Nothing here was ever in his search's language. */}
      {result.arabicName.total > 0 ? (
        <details className="bg-muted/40 rounded-xl border border-dashed px-3 py-2">
          <summary className="text-muted-foreground cursor-pointer text-[11px] font-semibold">
            {t("kw.film.arabicNamesCount", { n: fmtNumber(result.arabicName.total, lang) })}
          </summary>
          <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">{t("kw.film.arabicNamesHint")}</p>
          <div className="mt-2 space-y-3">
            {[...result.arabicName.long, ...result.arabicName.short].map((row) => (
              <ResultCard
                key={`ar-${row.id}`}
                video={row}
                hit={cover(row.title, row.tags)}
                unknown={unknown}
                badge={<FilmRowBadges row={row} />}
              />
            ))}
          </div>
        </details>
      ) : null}

      {/* Every other language: one toggle, nothing deleted. */}
      {result.other.total > 0 ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setOtherOpen((v) => !v)}
            aria-pressed={otherOpen}
            className={
              otherOpen
                ? "border-brand bg-brand/12 text-brand rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
                : "border-border text-muted-foreground hover:text-foreground rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
            }
          >
            {otherOpen
              ? t("kw.lang.showMine")
              : t("kw.film.otherCount", { n: fmtNumber(result.other.total, lang) })}
          </button>
          {otherOpen ? (
            <div className="space-y-3">
              {[...result.other.long, ...result.other.short].map((row) => (
                <ResultCard
                  key={`other-${row.id}`}
                  video={row}
                  hit={cover(row.title, row.tags)}
                  unknown={unknown}
                  badge={<FilmRowBadges row={row} />}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Why a row is here, and which query found it: the field that carried the film's name. */
function FilmRowBadges({ row }: { row: FilmTopRow }) {
  const { t } = usePrefs();
  return (
    <>
      <FilmFieldBadge field={row.matched} />
      <span className="border-border text-muted-foreground rounded-md border px-1.5 py-0.5 text-[10px] font-semibold" dir="auto">
        {t("kw.film.foundBy", { q: row.foundBy })}
      </span>
    </>
  );
}


/**
 * What language the search was in, and what that did to the list.
 *
 * It says which results are shown and how many others came back in another language, with
 * the button that brings them in. The old line here said "left out 19 results"; nothing is
 * left out now, it is one click away.
 */
function LanguageLine({
  language,
  total,
  allLangs,
  onToggle,
}: {
  language: KeywordLanguage;
  total: number;
  allLangs: boolean;
  onToggle: () => void;
}) {
  const { t, lang } = usePrefs();
  const other = language.ar + language.latin + language.other - language.matched;
  const why =
    language.query === "ar" ? t("kw.lang.ar") : language.query === "latin" ? t("kw.lang.latin") : t("kw.lang.none");
  return (
    <div className="bg-muted/60 space-y-1.5 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
      <p className="font-semibold" dir="auto">
        {why}
      </p>
      <p className="text-muted-foreground tabular-nums" dir="auto">
        {t("kw.lang.showing", { n: fmtNumber(language.matched, lang), m: fmtNumber(total, lang) })}
        {other > 0 ? ` ${t("kw.lang.other", { n: fmtNumber(other, lang) })}` : ""}
      </p>
      {other > 0 ? (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={allLangs}
          className={
            allLangs
              ? "border-brand bg-brand/12 text-brand rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
              : "border-border text-muted-foreground hover:text-foreground rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
          }
        >
          {allLangs ? t("kw.lang.showMine") : t("kw.lang.showAll", { n: fmtNumber(other, lang) })}
        </button>
      ) : null}
    </div>
  );
}
