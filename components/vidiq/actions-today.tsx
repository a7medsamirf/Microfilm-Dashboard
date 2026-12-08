"use client";

import Link from "next/link";
import { ArrowUpRight, Image as ImageIcon, Search, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { PanelNotice, useStudioJson } from "@/components/vidiq/studio-panel";
import { extraFor, fill } from "@/components/vidiq/dashboard-extras-texts";
import { fmtNumber } from "@/lib/format";
import type { ActionsData, Move } from "@/lib/analytics-extra";

const TINT: Record<Move["kind"], string> = {
  thumbnail: "#6366f1",
  push: "#0ea5e9",
  keyword: "#f59e0b",
};

const ICON = { thumbnail: ImageIcon, push: Send, keyword: Search };

export function ActionsToday({ days = 28 }: { days?: number }) {
  const { lang } = usePrefs();
  const x = extraFor(lang);
  const { data, state, error, reload } = useStudioJson<ActionsData>("/api/studio/actions", days);
  const n = (v: number, digits = 0) => fmtNumber(v, lang, digits);

  const copy = (move: Move) => {
    if (move.kind === "thumbnail") {
      return {
        title: fill(x.actThumbTitle, { video: move.videoTitle ?? "" }),
        why: fill(x.actThumbWhy, {
          imp: n(move.impressions ?? 0),
          ctr: n(move.ctr ?? 0, 1),
          avg: n(move.channelCtr ?? 0, 1),
        }),
      };
    }
    if (move.kind === "push") {
      return {
        title: fill(x.actPushTitle, { video: move.videoTitle ?? "" }),
        why: fill(x.actPushWhy, {
          pct: n(move.avgViewPct ?? 0, 1),
          views: n(move.views ?? 0),
          median: n(move.medianViews ?? 0),
        }),
      };
    }
    return {
      title: fill(x.actKeywordTitle, { term: move.term ?? "" }),
      why: fill(x.actKeywordWhy, {
        term: move.term ?? "",
        views: n(move.termViews ?? 0),
        growth: n(move.termGrowth ?? 0),
      }),
    };
  };

  const daysLabel = lang === "ar" ? (days >= 3 && days <= 10 ? `${n(days)} أيام` : `${n(days)} يوم`) : `${days} days`;

  return (
    <Card className="rise">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <Sparkles className="text-brand size-4" />
          {x.actionsTitle}
          {data?.mock ? (
            <Badge variant="outline" className="ms-1 text-[10px]">
              {x.mock}
            </Badge>
          ) : null}
        </CardTitle>
        <p className="text-muted-foreground text-[11px] sm:text-xs">{x.actionsSub}</p>
      </CardHeader>
      <CardContent className="pt-0">
        {state !== "ready" || !data ? (
          <PanelNotice state={state} errorText={fill(x.actionsError, { e: error })} onRetry={reload} />
        ) : data.moves.length === 0 ? (
          <p className="text-muted-foreground px-1 py-6 text-xs">{x.actionsEmpty}</p>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              {data.moves.map((move, i) => {
                const Icon = ICON[move.kind];
                const text = copy(move);
                return (
                  <Link
                    key={`${move.kind}-${i}`}
                    href={move.href}
                    className="group hover:border-brand/40 hover:bg-muted/40 flex flex-col gap-2 rounded-2xl border p-3 transition-colors"
                  >
                    <span
                      className="grid size-8 place-items-center rounded-xl text-white"
                      style={{ backgroundColor: TINT[move.kind] }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <p className="text-sm font-bold leading-snug" dir="auto">
                      {text.title}
                    </p>
                    <p className="text-muted-foreground text-[11px] leading-relaxed" dir="auto">
                      {text.why}
                    </p>
                    <span className="text-brand mt-auto inline-flex items-center gap-1 text-[11px] font-semibold">
                      {x.actOpen}
                      <ArrowUpRight className="size-3" />
                    </span>
                  </Link>
                );
              })}
            </div>
            <p className="text-muted-foreground mt-3 text-[10px]">{fill(x.actionsNote, { days: daysLabel })}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
