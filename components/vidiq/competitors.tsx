"use client";

import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { VideoThumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { YtChannel } from "@/lib/youtube";

export interface LiveCompetitor {
  channel: YtChannel;
  latestTitle: string | null;
  latestThumb: string | null;
  latestViews: number | null;
  latestId: string | null;
}

function ChannelCard({
  item,
  ownSubs,
  isYou,
}: {
  item: LiveCompetitor;
  ownSubs: number | null;
  isYou: boolean;
}) {
  const { lang, t } = usePrefs();
  const { channel } = item;
  const perSub = channel.subscribers > 0 ? channel.views / channel.subscribers : 0;
  const diff = ownSubs !== null && !isYou ? channel.subscribers - ownSubs : 0;
  return (
    <Card className={isYou ? "border-brand/40 bg-brand/5" : undefined}>
      <CardContent className="space-y-2.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-sm font-extrabold">{channel.title}</h3>
          {isYou ? <Badge>{t("compl.you")}</Badge> : null}
          {!isYou && ownSubs !== null ? (
            diff <= 0 ? (
              <Badge variant="success">{t("compl.ahead")}</Badge>
            ) : (
              <Badge variant="warning">{t("compl.behind", { n: fmtCompact(diff, lang) })}</Badge>
            )
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-sm font-extrabold">{fmtCompact(channel.subscribers, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("comp.subs")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold">{fmtCompact(channel.views, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("compl.totalViews")}</p>
          </div>
          <div>
            <p className="text-sm font-extrabold">{fmtNumber(channel.videoCount, lang)}</p>
            <p className="text-muted-foreground text-[10px]">{t("compl.videos")}</p>
          </div>
        </div>
        <p className="text-muted-foreground text-[11px] font-semibold">
          {t("compl.perSub")}: {fmtNumber(Math.round(perSub * 10) / 10, lang, 1)}
        </p>
        {item.latestTitle ? (
          <div className="flex items-start gap-3 border-t border-border/60 pt-2">
            {item.latestId ? (
              <VideoThumb
                id={item.latestId}
                title={item.latestTitle}
                thumbnail={item.latestThumb ?? undefined}
                className="w-20"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-muted-foreground text-[10px] font-semibold">{t("compl.latest")}</p>
              <a
                href={item.latestId ? `https://www.youtube.com/watch?v=${item.latestId}` : undefined}
                target="_blank"
                rel="noreferrer"
                className="hover:text-brand block truncate text-xs font-bold"
              >
                {item.latestTitle}
              </a>
              {item.latestViews !== null ? (
                <p className="text-muted-foreground text-[10px]">
                  {fmtCompact(item.latestViews, lang)} {t("common.views")}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function CompetitorsPage({
  configured,
  mocked,
  own,
  live,
}: {
  configured: boolean;
  mocked: boolean;
  own: YtChannel | null;
  live: LiveCompetitor[];
}) {
  const { t } = usePrefs();
  const ownSubs = own?.subscribers ?? null;
  const items: LiveCompetitor[] = [
    ...(own ? [{ channel: own, latestTitle: null, latestThumb: null, latestViews: null, latestId: null }] : []),
    ...live,
  ].sort((a, b) => b.channel.subscribers - a.channel.subscribers);

  return (
    <div className="space-y-4">
      <SectionHeading icon={Trophy} title={t("compl.title")} subtitle={t("compl.subtitle")} />
      {!configured ? (
        <>
          <SetupCard />
          <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
            {t("compl.noIds")}
          </p>
        </>
      ) : null}
      {configured && live.length === 0 && !mocked ? (
        <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
          {t("compl.noIds")}
        </p>
      ) : null}
      {configured && items.length > 0 ? (
        <>
          <h3 className="text-sm font-extrabold">{t("compl.live")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <ChannelCard
                key={item.channel.id}
                item={item}
                ownSubs={ownSubs}
                isYou={own !== null && item.channel.id === own.id}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
