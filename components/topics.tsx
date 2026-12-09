"use client";

import { Clapperboard, Flame, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { VideoThumb } from "@/components/vidiq/score";
import { cn } from "@/lib/utils";
import { formatLabel } from "@/lib/labels";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData, DemandLevel } from "@/lib/types";

const DEMAND_STYLE: Record<DemandLevel, { className: string; key: "topics.vh" | "topics.h" | "topics.m" | "topics.s" | "topics.l" | "topics.u" }> = {
  very_high: { className: "bg-danger/12 text-danger border-danger/20", key: "topics.vh" },
  high: { className: "bg-warning/14 text-warning border-warning/25", key: "topics.h" },
  medium: { className: "bg-[#0ea5e9]/12 text-[#0284c7] border-[#0ea5e9]/25 dark:text-[#38bdf8]", key: "topics.m" },
  steady: { className: "bg-muted text-muted-foreground border-border", key: "topics.s" },
  low: { className: "bg-muted text-muted-foreground border-border", key: "topics.l" },
  unknown: { className: "bg-muted text-muted-foreground border-border", key: "topics.u" },
};

export function Topics({ data, lang, t }: { data: DashboardData; lang: Lang; t: Translate }) {
  if (data.topics.length === 0) {
    return <p className="text-muted-foreground text-xs">{t("topics.empty")}</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {data.topics.map((topic, index) => {
        const style = DEMAND_STYLE[topic.demandLevel];
        // The topic came from a trending video: the thumbnail opens it, and so does the title.
        const videoUrl = topic.videoId ? `https://www.youtube.com/watch?v=${topic.videoId}` : null;
        const thumb = topic.videoId || topic.thumbnail;
        return (
          <Card
            key={`${topic.title}-${index}`}
            className="rise flex flex-col gap-2 p-4 transition-shadow hover:shadow-md"
            style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}
          >
            {thumb ? (
              videoUrl ? (
                <a href={videoUrl} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden>
                  <VideoThumb id={topic.videoId ?? ""} title={topic.title} thumbnail={topic.thumbnail} />
                </a>
              ) : (
                <VideoThumb id={topic.videoId ?? ""} title={topic.title} thumbnail={topic.thumbnail} />
              )
            ) : null}

            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold leading-snug" dir="auto">
                {videoUrl ? (
                  <a
                    href={videoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-brand underline-offset-2 hover:underline"
                  >
                    {topic.title}
                  </a>
                ) : (
                  topic.title
                )}
              </h3>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                  style.className,
                )}
              >
                {topic.demandLevel === "very_high" ? <Flame className="size-3" /> : <TrendingUp className="size-3" />}
                {t(style.key)}
              </span>
            </div>

            {topic.reason ? (
              <p className="text-muted-foreground text-[11px] leading-relaxed" dir="auto">
                {topic.reason}
              </p>
            ) : null}

            {topic.formatRaw ? (
              <div className="mt-auto pt-1">
                <span className="bg-brand/8 text-brand inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-semibold">
                  <Clapperboard className="size-3" />
                  <span dir="auto">{formatLabel(topic.formatRaw, lang)}</span>
                </span>
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
