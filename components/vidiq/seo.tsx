"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Gauge, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote } from "@/components/vidiq/score";
import { scoreVideoSeo, type SeoResult } from "@/lib/vidiq";
import { cn } from "@/lib/utils";

const CHECK_LABELS: Record<string, "seo.check.title_len" | "seo.check.title_hook" | "seo.check.title_number" | "seo.check.title_separator" | "seo.check.desc_len" | "seo.check.desc_chapters" | "seo.check.desc_links" | "seo.check.desc_hashtags" | "seo.check.tags_count" | "seo.check.tags_match" | "seo.check.engagement"> = {
  title_len: "seo.check.title_len",
  title_hook: "seo.check.title_hook",
  title_number: "seo.check.title_number",
  title_separator: "seo.check.title_separator",
  desc_len: "seo.check.desc_len",
  desc_chapters: "seo.check.desc_chapters",
  desc_links: "seo.check.desc_links",
  desc_hashtags: "seo.check.desc_hashtags",
  tags_count: "seo.check.tags_count",
  tags_match: "seo.check.tags_match",
  engagement: "seo.check.engagement",
};

function ResultCard({ result }: { result: SeoResult }) {
  const { t } = usePrefs();
  const tone =
    result.score >= 67 ? "text-success" : result.score >= 34 ? "text-warning" : "text-danger";
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-4">
          <span className={cn("text-4xl font-extrabold", tone)}>{result.score}</span>
          <div className="flex-1 space-y-1">
            <p className="text-sm font-extrabold">{t("seo.score")}</p>
            <Progress value={result.score} />
          </div>
        </div>
        <ul className="space-y-1.5">
          {result.checks.map((check) => (
            <li key={check.key} className="flex items-center gap-2 text-xs">
              {check.passed ? (
                <CheckCircle2 className="text-success size-4 shrink-0" />
              ) : (
                <XCircle className="text-danger size-4 shrink-0" />
              )}
              <span className={check.passed ? "" : "font-bold"}>{t(CHECK_LABELS[check.key] ?? "common.none")}</span>
              {check.detail ? <span className="text-muted-foreground">({check.detail})</span> : null}
              <Badge variant={check.passed ? "success" : "danger"} className="ms-auto">
                {check.passed ? t("seo.passed") : t("seo.fix")}
              </Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SeoTool({
  configured,
  ownVideos,
}: {
  configured: boolean;
  ownVideos: Array<{ id: string; title: string }>;
}) {
  const { t } = usePrefs();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [apiResult, setApiResult] = useState<SeoResult | null>(null);
  const [apiTitle, setApiTitle] = useState("");
  const [error, setError] = useState(false);

  const [manualTitle, setManualTitle] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [manualTags, setManualTags] = useState("");

  const manualResult = useMemo(() => {
    if (!manualTitle.trim() && !manualDesc.trim()) return null;
    return scoreVideoSeo({
      title: manualTitle,
      description: manualDesc,
      tags: manualTags.split(/[,،]/).map((s) => s.trim()).filter(Boolean),
      views: null,
      likes: null,
      comments: null,
      isShort: false,
    });
  }, [manualTitle, manualDesc, manualTags]);

  async function analyze(idOrUrl: string) {
    const value = idOrUrl.trim();
    if (!value || loading) return;
    setLoading(true);
    setError(false);
    setApiResult(null);
    try {
      const res = await fetch(`/api/youtube/video?id=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.found || !json.seo) throw new Error("not found");
      setApiResult(json.seo as SeoResult);
      setApiTitle(json.video?.title ?? "");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeading icon={Gauge} title={t("seo.title")} subtitle={t("seo.subtitle")} />
      <HonestNote textKey="seo.honest" />

      {configured ? (
        <div className="space-y-3">
          {ownVideos.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-muted-foreground text-[11px] font-semibold">{t("seo.pick")}</p>
              <div className="flex flex-wrap gap-1.5">
                {ownVideos.slice(0, 8).map((video) => (
                  <button
                    key={video.id}
                    onClick={() => void analyze(video.id)}
                    className="bg-muted hover:bg-brand/12 hover:text-brand max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  >
                    {video.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void analyze(url);
            }}
          >
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t("seo.orUrl")}
              dir="ltr"
              className="bg-card border-border/80 focus:border-brand min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
            />
            <Button type="submit" disabled={loading || !url.trim()}>
              {loading ? t("kw.loading") : t("seo.analyze")}
            </Button>
          </form>
          {error ? <p className="text-danger text-xs font-semibold">{t("kw.error")}</p> : null}
          {apiResult ? (
            <div className="space-y-2">
              {apiTitle ? <p className="text-sm font-extrabold">{apiTitle}</p> : null}
              <ResultCard result={apiResult} />
            </div>
          ) : null}
        </div>
      ) : (
        <SetupCard />
      )}

      <div className="space-y-3 border-t border-border/60 pt-4">
        <div>
          <h3 className="text-sm font-extrabold">{t("seo.manual.title")}</h3>
          <p className="text-muted-foreground text-[11px]">{t("seo.manual.desc")}</p>
        </div>
        <div className="grid gap-2">
          <input
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder={t("seo.field.title")}
            className="bg-card border-border/80 focus:border-brand rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
          />
          <textarea
            value={manualDesc}
            onChange={(e) => setManualDesc(e.target.value)}
            placeholder={t("seo.field.desc")}
            rows={4}
            className="bg-card border-border/80 focus:border-brand rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
          />
          <input
            value={manualTags}
            onChange={(e) => setManualTags(e.target.value)}
            placeholder={t("seo.field.tags")}
            className="bg-card border-border/80 focus:border-brand rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors"
          />
        </div>
        {manualResult ? <ResultCard result={manualResult} /> : null}
      </div>
    </div>
  );
}
