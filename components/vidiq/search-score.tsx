"use client";

import { Card, CardContent } from "@/components/ui/card";
import { ScorePill } from "@/components/vidiq/score";
import { usePrefs } from "@/components/prefs";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { SearchScore } from "@/lib/search-score";

/**
 * The search-score panel, the shape vidIQ shows for a keyword: one number out of 100,
 * Volume and Competition beside it with the inputs they were computed from, the views and
 * subscriber averages across the results, and the channels holding the most views.
 *
 * Nothing is hidden: the formula line spells out the arithmetic with the real numbers, so
 * a score of 61 can be read back to the two medians and the one share behind it.
 */
export function SearchScorePanel({ score }: { score: SearchScore }) {
  const { t, lang } = usePrefs();
  if (score.sample === 0) {
    return (
      <Card>
        <CardContent className="p-4">
          <p className="text-muted-foreground text-[11px]">{t("kw.score.none")}</p>
        </CardContent>
      </Card>
    );
  }
  const comp = score.competitionInputs;
  const vol = score.volumeInputs;
  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-extrabold">{t("kw.score.title")}</p>
          <span className="text-muted-foreground text-[11px] font-semibold">
            {t("kw.score.sample", { n: fmtNumber(score.sample, lang) })}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-around gap-4">
          <ScorePill value={score.score} label={t("kw.score.overall")} />
          <ScorePill value={score.volume} label={t("kw.score.volume")} />
          <ScorePill value={score.competition} label={t("kw.score.competition")} />
        </div>

        <div className="space-y-1.5 border-t border-border/60 pt-3 text-[11px] leading-relaxed">
          <p className="text-foreground font-semibold tabular-nums" dir="auto">
            {t("kw.score.formula", {
              v: fmtNumber(score.volume, lang),
              c: fmtNumber(score.competition, lang),
              s: fmtNumber(score.score, lang),
            })}
          </p>
          <p className="text-muted-foreground tabular-nums" dir="auto">
            {t("kw.score.volumeInput", {
              v: fmtCompact(vol.medianViewsPerDay, lang),
              full: fmtCompact(vol.fullScale, lang),
            })}
          </p>
          <p className="text-muted-foreground tabular-nums" dir="auto">
            {t("kw.score.competitionInput", {
              subs: comp.medianSubs === null ? "—" : fmtCompact(comp.medianSubs, lang),
              full: fmtCompact(comp.fullScale, lang),
              share: `${Math.round(comp.bigShare * 100)}%`,
              big: fmtCompact(comp.bigSubs, lang),
            })}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-center sm:grid-cols-5">
          <div>
            <p className="text-sm font-extrabold tabular-nums">{fmtCompact(score.averageViews, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("kw.score.avgViews")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">{fmtCompact(score.highestViews, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("kw.score.maxViews")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">
              {score.averageSubs === null ? "—" : fmtCompact(score.averageSubs, lang)}
            </p>
            <p className="text-muted-foreground text-[10px]">{t("kw.score.avgSubs")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">
              {fmtNumber(score.averageAgeDays, lang)} {t("kw.film.days")}
            </p>
            <p className="text-muted-foreground text-[10px]">{t("kw.score.avgAge")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold tabular-nums">{fmtNumber(score.medianViewsPerHour, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("kw.score.vph")}</p>
          </div>
        </div>

        {score.topChannels.length ? (
          <div className="space-y-1.5 border-t border-border/60 pt-3">
            <p className="text-[11px] font-extrabold">{t("kw.score.topChannels")}</p>
            {score.topChannels.map((channel) => (
              <div key={channel.channelId} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold" dir="auto">
                  {channel.channelTitle}
                </span>
                <span className="text-muted-foreground shrink-0 tabular-nums" dir="auto">
                  {t("kw.score.channelVideos", {
                    n: fmtNumber(channel.videos, lang),
                    share: `${Math.round(channel.share * 100)}%`,
                  })}
                  {" · "}
                  {channel.subs === null ? "—" : fmtCompact(channel.subs, lang)}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[10px] leading-relaxed">
          {t("kw.score.honest")}
        </p>
      </CardContent>
    </Card>
  );
}
