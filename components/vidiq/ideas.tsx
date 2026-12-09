"use client";

import { Lightbulb } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { fmtCompact } from "@/lib/format";
import type { IdeaCard } from "@/lib/vidiq";

const DEMAND_VARIANT = { very_high: "success", high: "default", medium: "secondary" } as const;

export function IdeasBoard({
  ideas,
  source,
  configured,
}: {
  ideas: IdeaCard[];
  /** "api" = built from the trending search; "empty" = it answered with nothing; "none" = no key. */
  source: "api" | "empty" | "none";
  configured: boolean;
}) {
  const { lang, t } = usePrefs();
  return (
    <div className="space-y-4">
      <SectionHeading icon={Lightbulb} title={t("ideas.title")} subtitle={t("ideas.subtitle")} />
      <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
        {t(source === "api" ? "ideas.fromApi" : source === "empty" ? "ideas.fromEmpty" : "ideas.fromNone")}
      </p>
      {!configured ? <SetupCard /> : null}
      {ideas.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-xs">{t("ideas.empty")}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {ideas.map((idea) => (
            <Card key={idea.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-extrabold leading-snug">{idea.title}</h3>
                  <Badge variant={DEMAND_VARIANT[idea.demand]} className="shrink-0">
                    {t(
                      idea.demand === "very_high"
                        ? "topics.vh"
                        : idea.demand === "high"
                          ? "topics.h"
                          : "topics.m",
                    )}
                  </Badge>
                </div>
                <div className="space-y-1">
                  <p className="text-muted-foreground text-[11px] font-semibold">{t("ideas.why")}</p>
                  <p className="text-xs leading-relaxed">{idea.reason}</p>
                  {idea.evidenceViews !== null && idea.evidenceDays !== null ? (
                    <p className="text-success text-[11px] font-bold">
                      {t("ideas.evidence", {
                        views: fmtCompact(idea.evidenceViews, lang),
                        days: idea.evidenceDays,
                      })}
                    </p>
                  ) : null}
                </div>
                <div className="mt-auto space-y-2 border-t border-border/60 pt-2.5">
                  <p className="text-[11px]">
                    <span className="text-muted-foreground font-semibold">{t("ideas.format")}: </span>
                    <span className="font-bold">{t(`ideas.format.${idea.format}`)}</span>
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {idea.tags.map((tag) => (
                      <span key={tag} className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px]">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
