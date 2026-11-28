"use client";

import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Braces,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSearch,
  Hash,
  Images,
  Languages,
  ListTree,
  Loader2,
  MessageSquare,
  PlayCircle,
  Tag,
  ThumbsUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote } from "@/components/vidiq/score";
import { fmtDate, fmtNumber, fmtPercent } from "@/lib/format";
import { bestThumbnail, categoryName, derivedMetrics, enumLabel, formatDuration, thumbnailLadder, type ThumbRow } from "@/lib/video-meta";
import type { VideoMetadataPayload } from "@/lib/youtube-metadata";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function useClipboard() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = useCallback(async (key: string, text: string) => {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1600);
    } catch {
      setCopied(null);
    }
  }, []);
  return { copied, copy };
}

function CopyButton({
  id,
  label,
  text,
  copied,
  onCopy,
}: {
  id: string;
  label: string;
  text: string;
  copied: string | null;
  onCopy: (key: string, value: string) => void;
}) {
  const { t } = usePrefs();
  const done = copied === id;
  return (
    <Button variant="outline" size="sm" onClick={() => onCopy(id, text)} disabled={!text}>
      {done ? <Check className="text-success size-3.5" /> : <Copy className="size-3.5" />}
      <span>{done ? t("vm.copied") : label}</span>
    </Button>
  );
}

function Row({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="border-border/50 flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5 border-b py-1.5 last:border-0">
      <span className="text-muted-foreground text-[11px] font-semibold">{label}</span>
      <span
        dir={mono ? "ltr" : undefined}
        className={cn("min-w-0 break-words text-end text-xs font-bold", mono && "font-mono text-[11px] font-medium")}
      >
        {children}
      </span>
    </div>
  );
}

function Stat({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div className="bg-muted/40 rounded-xl px-3 py-2.5">
      <div className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold">
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-base font-extrabold tabular-nums">{value}</p>
      {hint ? <p className="text-muted-foreground text-[10px] leading-tight">{hint}</p> : null}
    </div>
  );
}

function DetailCard({
  title,
  icon: Icon,
  note,
  children,
}: {
  title: string;
  icon: LucideIcon;
  note?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <span className="bg-brand/10 text-brand grid size-7 shrink-0 place-items-center rounded-lg">
            <Icon className="size-3.5" />
          </span>
          <h3 className="text-sm font-extrabold">{title}</h3>
        </div>
        {children}
        {note ? <p className="text-muted-foreground pt-1 text-[10px] leading-relaxed">{note}</p> : null}
      </CardContent>
    </Card>
  );
}

function ThumbCard({
  row,
  videoId,
  copied,
  onCopy,
}: {
  row: ThumbRow;
  videoId: string;
  copied: string | null;
  onCopy: (key: string, value: string) => void;
}) {
  const { t } = usePrefs();
  const [broken, setBroken] = useState(false);
  const done = copied === `thumb-${row.key}`;
  if (broken) return null;
  return (
    <div className="border-border/70 bg-muted/30 overflow-hidden rounded-xl border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={row.url}
        alt={row.key}
        onError={() => setBroken(true)}
        className="aspect-video w-full bg-black/10 object-cover"
      />
      <div className="space-y-1.5 p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-bold" dir="ltr">
            {row.key}
          </span>
          <span className="text-muted-foreground text-[10px] tabular-nums" dir="ltr">
            {row.width}×{row.height}
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          <a
            href={`/api/youtube/thumbnail?v=${videoId}&size=${row.file}`}
            className="border-border bg-card hover:bg-muted/60 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold"
          >
            <Download className="size-3" />
            {t("vm.download")}
          </a>
          <a
            href={row.url}
            target="_blank"
            rel="noreferrer"
            className="border-border bg-card hover:bg-muted/60 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold"
          >
            <ExternalLink className="size-3" />
            {t("vm.open")}
          </a>
          <button
            type="button"
            onClick={() => onCopy(`thumb-${row.key}`, row.url)}
            className="border-border bg-card hover:bg-muted/60 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold"
          >
            {done ? <Check className="text-success size-3" /> : <Copy className="size-3" />}
            {done ? t("vm.copied") : t("vm.copy")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function VideoMetadataTool({ configured, mocked }: { configured: boolean; mocked: boolean }) {
  const { t, lang } = usePrefs();
  const { copied, copy } = useClipboard();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<VideoMetadataPayload | null>(null);
  const [error, setError] = useState<"bad_id" | "not_found" | "api_error" | "nokey" | null>(null);

  const video = payload?.video ?? null;
  const channel = payload?.channel ?? null;
  const videoId: string = video?.id ?? payload?.requestedId ?? "";
  const snippet = video?.snippet ?? {};
  const content = video?.contentDetails ?? {};
  const stats = video?.statistics ?? {};
  const status = video?.status ?? {};
  const topics = video?.topicDetails ?? {};
  const recording = video?.recordingDetails ?? null;
  const live = video?.liveStreamingDetails ?? null;
  const localizations: Record<string, any> = video?.localizations ?? {};

  const metrics = useMemo(() => (video ? derivedMetrics(video) : null), [video]);
  const thumbs = useMemo(() => (video ? thumbnailLadder(videoId, snippet.thumbnails) : []), [video, videoId, snippet.thumbnails]);
  const jsonText = useMemo(() => (video ? JSON.stringify({ video, channel }, null, 2) : ""), [video, channel]);
  const tags: string[] = Array.isArray(snippet.tags) ? snippet.tags : [];
  const description: string = typeof snippet.description === "string" ? snippet.description : "";

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const value = input.trim();
    if (!value || loading) return;
    if (!configured) {
      setError("nokey");
      setPayload(null);
      return;
    }
    setLoading(true);
    setError(null);
    setPayload(null);
    try {
      const res = await fetch(`/api/youtube/metadata?id=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = (await res.json()) as VideoMetadataPayload;
      if (json.error === "bad_id") setError("bad_id");
      else if (json.error === "not_found") setError("not_found");
      else if (json.error === "api_error") setError("api_error");
      else if (!json.found || !json.video) setError("not_found");
      else setPayload(json);
    } catch {
      setError("api_error");
    } finally {
      setLoading(false);
    }
  }

  function downloadJson() {
    if (!jsonText) return;
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${videoId || "video"}-metadata.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const privacyTone =
    status.privacyStatus === "public" ? "success" : status.privacyStatus === "unlisted" ? "warning" : "secondary";

  return (
    <div className="space-y-4">
      <SectionHeading
        icon={FileSearch}
        title={t("vm.title")}
        subtitle={t("vm.subtitle")}
        action={mocked ? <Badge variant="warning">{t("vm.mockBadge")}</Badge> : undefined}
      />
      <HonestNote textKey="vm.honest" />

      <Card>
        <CardContent className="space-y-2 p-4 sm:p-5">
          <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <FileSearch className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 my-auto size-4" />
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t("vm.placeholder")}
                dir="ltr"
                inputMode="url"
                spellCheck={false}
                className="border-border bg-background focus-visible:ring-ring/50 h-11 w-full rounded-full border py-0 pl-10 pr-3 text-sm outline-none focus-visible:ring-2"
              />
            </div>
            <Button type="submit" disabled={loading || !input.trim()} className="h-11">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <FileSearch className="size-4" />}
              <span>{loading ? t("vm.loading") : t("vm.button")}</span>
            </Button>
          </form>
          <p className="text-muted-foreground text-[11px]">{t("vm.hint")}</p>
        </CardContent>
      </Card>

      {!configured ? (
        <div className="space-y-2">
          <p className="text-danger text-xs font-bold">{t("vm.noKey")}</p>
          <SetupCard />
        </div>
      ) : null}

      {error ? (
        <Card className="border-danger/40 bg-danger/5">
          <CardContent className="p-4 text-xs font-bold">
            {error === "bad_id"
              ? t("vm.badId")
              : error === "not_found"
                ? t("vm.notFound")
                : error === "nokey"
                  ? t("vm.noKey")
                  : t("vm.apiError")}
          </CardContent>
        </Card>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          <div className="bg-muted/60 aspect-video w-full animate-pulse rounded-2xl" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="bg-muted/60 h-16 animate-pulse rounded-xl" />
            ))}
          </div>
        </div>
      ) : null}

      {!payload && !loading && !error ? (
        <Card className="border-dashed">
          <CardContent className="space-y-1 p-6 text-center">
            <p className="text-sm font-extrabold">{t("vm.empty")}</p>
            <p className="text-muted-foreground text-xs leading-relaxed">{t("vm.emptyHint")}</p>
          </CardContent>
        </Card>
      ) : null}

      {payload && video && metrics ? (
        <div className="space-y-4">
          {/* Hero */}
          <Card className="overflow-hidden">
            <div className="grid sm:grid-cols-[minmax(0,320px)_1fr]">
              <div className="relative aspect-video w-full bg-black/80 sm:aspect-auto sm:h-full sm:min-h-[190px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={bestThumbnail(videoId, snippet.thumbnails)}
                  alt={snippet.title ?? ""}
                  className="h-full w-full object-cover"
                />
                <a
                  href={`https://www.youtube.com/watch?v=${videoId}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("vm.watch")}
                  className="absolute inset-0 grid place-items-center bg-black/25 opacity-0 transition-opacity hover:opacity-100"
                >
                  <PlayCircle className="size-12 text-white drop-shadow-lg" />
                </a>
              </div>
              <div className="space-y-3 p-4 sm:p-5">
              <h1 className="text-base font-extrabold leading-snug sm:text-xl">{snippet.title || "—"}</h1>
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                <span className="text-foreground">{snippet.channelTitle || "—"}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" />
                  {fmtDate(snippet.publishedAt, lang)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" />
                  {formatDuration(metrics.durationSec)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="size-3.5" />
                  {fmtNumber(num(stats.viewCount), lang)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="default">{categoryName(snippet.categoryId, lang)}</Badge>
                {content.definition ? <Badge variant="secondary">{String(content.definition).toUpperCase()}</Badge> : null}
                {content.caption === "true" ? <Badge variant="success">CC</Badge> : null}
                {status.privacyStatus ? <Badge variant={privacyTone}>{enumLabel("privacyStatus", status.privacyStatus, lang)}</Badge> : null}
                {metrics.isShort ? <Badge variant="warning">Short</Badge> : null}
                {snippet.defaultLanguage ? <Badge variant="outline">{snippet.defaultLanguage}</Badge> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton id="title" label={t("vm.copyTitle")} text={snippet.title ?? ""} copied={copied} onCopy={copy} />
                <CopyButton id="desc" label={t("vm.copyDesc")} text={description} copied={copied} onCopy={copy} />
                <CopyButton id="tags" label={t("vm.copyTags")} text={tags.join(", ")} copied={copied} onCopy={copy} />
                <CopyButton id="json" label={t("vm.copyJson")} text={jsonText} copied={copied} onCopy={copy} />
                <Button variant="ghost" size="sm" onClick={downloadJson}>
                  <Download className="size-3.5" />
                  <span>{t("vm.downloadJson")}</span>
                </Button>
                <a
                  href={`https://www.youtube.com/watch?v=${videoId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-muted hover:bg-muted/70 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                >
                  <ExternalLink className="size-3.5" />
                  <span>{t("vm.watch")}</span>
                </a>
              </div>
              </div>
            </div>
          </Card>

          {/* Derived */}
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="bg-brand/10 text-brand grid size-7 place-items-center rounded-lg">
                  <ListTree className="size-3.5" />
                </span>
                <h3 className="text-sm font-extrabold">{t("vm.section.computed")}</h3>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat
                  icon={Eye}
                  label={t("vm.c.vpd")}
                  value={fmtNumber(metrics.viewsPerDay, lang, 0)}
                  hint={t("vm.vpdNote")}
                />
                <Stat icon={ThumbsUp} label={t("vm.c.likeRate")} value={fmtPercent(metrics.likeRate, lang)} />
                <Stat icon={MessageSquare} label={t("vm.c.commentRate")} value={fmtPercent(metrics.commentRate, lang)} />
                <Stat icon={ListTree} label={t("vm.c.engagement")} value={fmtPercent(metrics.engagementRate, lang)} />
                <Stat
                  icon={Calendar}
                  label={t("vm.c.age")}
                  value={t("vm.days", { n: fmtNumber(Math.floor(metrics.ageDays), lang) })}
                />
                <Stat icon={Clock} label={t("vm.f.duration")} value={formatDuration(metrics.durationSec)} />
                <Stat icon={Tag} label={t("vm.c.tagsCount")} value={fmtNumber(metrics.tagCount, lang)} />
                <Stat icon={FileSearch} label={t("vm.c.descLen")} value={fmtNumber(metrics.descriptionLength, lang)} />
              </div>
            </CardContent>
          </Card>

          {/* Statistics */}
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="bg-brand/10 text-brand grid size-7 place-items-center rounded-lg">
                  <Eye className="size-3.5" />
                </span>
                <h3 className="text-sm font-extrabold">{t("vm.section.stats")}</h3>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat icon={Eye} label={t("vm.c.views")} value={fmtNumber(num(stats.viewCount), lang)} />
                <Stat icon={ThumbsUp} label={t("vm.c.likes")} value={fmtNumber(num(stats.likeCount), lang)} />
                <Stat icon={MessageSquare} label={t("vm.c.comments")} value={fmtNumber(num(stats.commentCount), lang)} />
                <Stat icon={Tag} label={t("vm.c.favorites")} value={fmtNumber(num(stats.favoriteCount), lang)} />
              </div>
              <p className="text-muted-foreground text-[10px]">{t("vm.statsNote")}</p>
            </CardContent>
          </Card>

          {/* Snippet */}
          <DetailCard title={t("vm.section.snippet")} icon={FileSearch}>
            <Row label={t("vm.f.id")} mono>
              {videoId}
            </Row>
            <Row label={t("vm.f.channel")}>{snippet.channelTitle || "—"}</Row>
            <Row label={t("vm.f.channelId")} mono>
              {snippet.channelId || "—"}
            </Row>
            <Row label={t("vm.f.published")}>{fmtDate(snippet.publishedAt, lang)}</Row>
            <Row label={t("vm.f.category")}>
              {categoryName(snippet.categoryId, lang)}
              {snippet.categoryId ? <span className="text-muted-foreground"> (#{snippet.categoryId})</span> : null}
            </Row>
            <Row label={t("vm.f.lang")}>{snippet.defaultLanguage || "—"}</Row>
            <Row label={t("vm.f.audioLang")}>{snippet.defaultAudioLanguage || "—"}</Row>
            <Row label={t("vm.f.liveContent")}>{enumLabel("liveBroadcastContent", snippet.liveBroadcastContent, lang)}</Row>
            {snippet.localized?.title ? <Row label={t("vm.f.localizedTitle")}>{snippet.localized.title}</Row> : null}
            {content.regionRestriction ? (
              <Row label={t("vm.f.regionBlocked")}>
                {(content.regionRestriction.blocked ?? []).join(", ") || (content.regionRestriction.allowed ?? []).join(", ") || "—"}
              </Row>
            ) : null}
          </DetailCard>

          {/* Tags */}
          <DetailCard title={`${t("vm.section.tags")} (${fmtNumber(tags.length, lang)})`} icon={Tag} note={t("vm.tagsNote")}>
            {tags.length ? (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag, index) => (
                  <button
                    key={`${tag}-${index}`}
                    type="button"
                    onClick={() => copy(`tag-${index}`, tag)}
                    className="bg-muted hover:bg-muted/70 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  >
                    {copied === `tag-${index}` ? <Check className="text-success me-1 inline size-3" /> : null}
                    {tag}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">{t("common.none")}</p>
            )}
          </DetailCard>

          {/* Description */}
          <DetailCard title={t("vm.section.desc")} icon={FileSearch}>
            <div className="flex flex-wrap gap-2">
              <CopyButton id="desc2" label={t("vm.copyDesc")} text={description} copied={copied} onCopy={copy} />
            </div>
            <pre className="bg-muted/40 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl p-3 text-[11px] leading-relaxed">
              {description || t("common.none")}
            </pre>
          </DetailCard>

          {/* Hashtags + chapters */}
          {metrics.hashtags.length || metrics.chapters.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {metrics.hashtags.length ? (
                <DetailCard title={t("vm.section.hashtags")} icon={Hash} note={t("vm.hashtagsNote")}>
                  <div className="flex flex-wrap gap-1.5">
                    {metrics.hashtags.map((tag) => (
                      <Badge key={tag} variant="outline">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </DetailCard>
              ) : null}
              {metrics.chapters.length ? (
                <DetailCard title={t("vm.section.chapters")} icon={ListTree} note={t("vm.chaptersNote")}>
                  <ul className="space-y-1">
                    {metrics.chapters.map((chapter, index) => (
                      <li key={`${chapter.label}-${index}`} className="flex items-center gap-2 text-[11px]">
                        <span className="text-brand bg-brand/10 rounded-md px-1.5 py-0.5 font-mono font-bold" dir="ltr">
                          {chapter.label}
                        </span>
                        <span className="min-w-0 truncate font-semibold">{chapter.title || "—"}</span>
                      </li>
                    ))}
                  </ul>
                </DetailCard>
              ) : null}
            </div>
          ) : null}

          {/* contentDetails */}
          <DetailCard title={t("vm.section.content")} icon={Clock}>
            <Row label={t("vm.f.duration")}>
              {formatDuration(metrics.durationSec)} <span className="text-muted-foreground font-mono text-[10px]">({content.duration || "—"})</span>
            </Row>
            <Row label={t("vm.f.definition")}>{content.definition ? String(content.definition).toUpperCase() : "—"}</Row>
            <Row label={t("vm.f.dimension")}>{enumLabel("dimension", content.dimension, lang)}</Row>
            <Row label={t("vm.f.caption")}>{content.caption === "true" ? t("vm.yes") : t("vm.no")}</Row>
            <Row label={t("vm.f.licensed")}>{content.licensedContent ? t("vm.yes") : t("vm.no")}</Row>
            <Row label={t("vm.f.projection")}>{enumLabel("projection", content.projection, lang)}</Row>
            <Row label={t("vm.f.customThumb")}>{content.hasCustomThumbnail ? t("vm.yes") : t("vm.no")}</Row>
          </DetailCard>

          {/* status */}
          <DetailCard title={t("vm.section.status")} icon={Check}>
            <Row label={t("vm.f.privacy")}>{enumLabel("privacyStatus", status.privacyStatus, lang)}</Row>
            <Row label={t("vm.f.uploadStatus")}>{enumLabel("uploadStatus", status.uploadStatus, lang)}</Row>
            <Row label={t("vm.f.license")}>{enumLabel("license", status.license, lang)}</Row>
            <Row label={t("vm.f.embeddable")}>{status.embeddable ? t("vm.yes") : t("vm.no")}</Row>
            <Row label={t("vm.f.publicStats")}>{status.publicStatsViewable ? t("vm.yes") : t("vm.no")}</Row>
            <Row label={t("vm.f.madeForKids")}>{status.madeForKids ? t("vm.yes") : t("vm.no")}</Row>
          </DetailCard>

          {/* topics */}
          {topics.topicCategories?.length || topics.topicIds?.length ? (
            <DetailCard title={t("vm.section.topics")} icon={Tag}>
              <div className="flex flex-wrap gap-1.5">
                {(topics.topicCategories ?? []).map((url: string) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-brand/10 text-brand hover:bg-brand/15 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  >
                    <ExternalLink className="size-3" />
                    {url.split("/wiki/")[1]?.replace(/_/g, " ") ?? url}
                  </a>
                ))}
                {(topics.topicIds ?? []).map((id: string) => (
                  <Badge key={id} variant="secondary">
                    {id}
                  </Badge>
                ))}
              </div>
            </DetailCard>
          ) : null}

          {/* localizations */}
          {Object.keys(localizations).length ? (
            <DetailCard title={t("vm.section.localizations")} icon={Languages} note={t("vm.localizationsNote")}>
              <div className="space-y-2">
                {Object.entries(localizations).map(([code, value]) => (
                  <div key={code} className="border-border/60 rounded-xl border p-2.5">
                    <div className="mb-1 flex items-center gap-2">
                      <Badge variant="outline">{code}</Badge>
                      <span className="min-w-0 truncate text-[11px] font-bold">{value?.title ?? "—"}</span>
                    </div>
                    <p className="text-muted-foreground line-clamp-3 text-[10px] leading-relaxed">
                      {value?.description ?? ""}
                    </p>
                  </div>
                ))}
              </div>
            </DetailCard>
          ) : null}

          {/* recording + live */}
          {recording?.recordingDate || recording?.location ? (
            <DetailCard title={t("vm.section.record")} icon={Calendar}>
              {recording.recordingDate ? <Row label={t("vm.f.recordingDate")}>{fmtDate(recording.recordingDate, lang)}</Row> : null}
              {recording.location?.description ? <Row label={t("vm.f.recordingLoc")}>{recording.location.description}</Row> : null}
            </DetailCard>
          ) : null}

          {live ? (
            <DetailCard title={t("vm.section.live")} icon={PlayCircle}>
              {live.scheduledStartTime ? <Row label={t("vm.f.scheduledStart")}>{fmtDate(live.scheduledStartTime, lang)}</Row> : null}
              {live.actualStartTime ? <Row label={t("vm.f.liveStart")}>{fmtDate(live.actualStartTime, lang)}</Row> : null}
              {live.actualEndTime ? <Row label={t("vm.f.liveEnd")}>{fmtDate(live.actualEndTime, lang)}</Row> : null}
              {live.concurrentViewers ? <Row label={t("vm.f.liveViewers")}>{fmtNumber(num(live.concurrentViewers), lang)}</Row> : null}
            </DetailCard>
          ) : null}

          {/* thumbnails */}
          <DetailCard title={t("vm.section.thumbs")} icon={Images} note={t("vm.thumbsNote")}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {thumbs.map((row) => (
                <ThumbCard key={row.key} row={row} videoId={videoId} copied={copied} onCopy={copy} />
              ))}
            </div>
          </DetailCard>

          {/* channel */}
          {channel ? (
            <DetailCard title={t("vm.section.channel")} icon={Images} note={t("vm.channelNote")}>
              <div className="flex items-center gap-3 pb-1">
                {channel.snippet?.thumbnails?.default?.url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={channel.snippet.thumbnails.default.url}
                    alt={channel.snippet?.title ?? ""}
                    className="size-11 shrink-0 rounded-full object-cover"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold">{channel.snippet?.title ?? "—"}</p>
                  <p className="text-muted-foreground text-[11px] font-semibold" dir="ltr">
                    {channel.snippet?.customUrl ?? ""}
                  </p>
                </div>
                <a
                  href={`https://www.youtube.com/channel/${channel.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand ms-auto inline-flex shrink-0 items-center gap-1 text-[11px] font-bold"
                >
                  <ExternalLink className="size-3" />
                  {t("vm.channelPage")}
                </a>
              </div>
              <Row label={t("vm.ch.subs")}>{fmtNumber(num(channel.statistics?.subscriberCount), lang)}</Row>
              <Row label={t("vm.ch.views")}>{fmtNumber(num(channel.statistics?.viewCount), lang)}</Row>
              <Row label={t("vm.ch.videos")}>{fmtNumber(num(channel.statistics?.videoCount), lang)}</Row>
              <Row label={t("vm.ch.created")}>{fmtDate(channel.snippet?.publishedAt, lang)}</Row>
              <Row label={t("vm.ch.country")}>{channel.snippet?.country ?? channel.brandingSettings?.channel?.country ?? "—"}</Row>
              <Row label={t("vm.f.channelId")} mono>
                {channel.id}
              </Row>
              {channel.brandingSettings?.channel?.keywords ? (
                <Row label={t("vm.ch.keywords")}>
                  <span className="line-clamp-2 text-start font-medium" dir="ltr">
                    {channel.brandingSettings.channel.keywords}
                  </span>
                </Row>
              ) : null}
            </DetailCard>
          ) : null}

          {/* raw json */}
          <Card>
            <CardContent className="space-y-2 p-4 sm:p-5">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2">
                  <span className="bg-brand/10 text-brand grid size-7 shrink-0 place-items-center rounded-lg">
                    <Braces className="size-3.5" />
                  </span>
                  <h3 className="text-sm font-extrabold">{t("vm.section.raw")}</h3>
                  <span className="text-muted-foreground ms-auto text-[10px] group-open:hidden">{t("vm.open")}</span>
                </summary>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton id="json2" label={t("vm.copyJson")} text={jsonText} copied={copied} onCopy={copy} />
                  <Button variant="outline" size="sm" onClick={downloadJson}>
                    <Download className="size-3.5" />
                    <span>{t("vm.downloadJson")}</span>
                  </Button>
                </div>
                <pre
                  dir="ltr"
                  className="bg-muted/50 mt-2 max-h-96 overflow-auto rounded-xl p-3 text-left font-mono text-[10px] leading-relaxed"
                >
                  {jsonText}
                </pre>
                <p className="text-muted-foreground mt-1 text-[10px]">{t("vm.rawNote")}</p>
              </details>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
