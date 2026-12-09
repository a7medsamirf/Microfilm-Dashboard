"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Users, Eye, Clapperboard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote } from "@/components/vidiq/score";
import { fmtCompact, fmtDelta, fmtNumber } from "@/lib/format";

interface Stats {
  subscribers: number;
  views: number;
  videoCount: number;
  title: string;
}

function BigCard({
  icon: Icon,
  label,
  value,
  delta,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  delta: number | null;
}) {
  const { lang, t } = usePrefs();
  return (
    <Card>
      <CardContent className="space-y-2 p-5">
        <div className="flex items-center justify-between">
          <span className="bg-brand/10 text-brand grid size-9 place-items-center rounded-xl">
            <Icon className="size-4" />
          </span>
          {delta !== null && delta !== 0 ? (
            <Badge variant={delta > 0 ? "success" : "danger"}>{fmtDelta(delta, lang)}</Badge>
          ) : null}
        </div>
        <p className="text-2xl font-extrabold tabular-nums sm:text-3xl">{fmtNumber(value, lang)}</p>
        <p className="text-muted-foreground text-[11px] font-semibold">{label}</p>
      </CardContent>
    </Card>
  );
}

export function LiveStats({
  configured,
  initial,
  analyticsFallback,
}: {
  configured: boolean;
  initial: Stats | null;
  analyticsFallback: { subscribers: number | null; views28: number | null; updatedAt: string | null };
}) {
  const { t } = usePrefs();
  const [stats, setStats] = useState<Stats | null>(initial);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const startRef = useRef<Stats | null>(initial);

  useEffect(() => {
    if (!configured) return;
    let stop = false;
    async function tick() {
      try {
        const res = await fetch("/api/youtube/channel", { cache: "no-store" });
        const json = await res.json();
        if (!json.ok || !json.stats) throw new Error("bad");
        if (stop) return;
        setStats({
          subscribers: json.stats.subscribers,
          views: json.stats.views,
          videoCount: json.stats.videoCount,
          title: json.stats.title,
        });
        setLastUpdate(new Date().toLocaleTimeString());
        setFailed(false);
      } catch {
        if (!stop) setFailed(true);
      }
    }
    void tick();
    const timer = window.setInterval(tick, 60_000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [configured]);

  const start = startRef.current;
  const delta = (key: keyof Pick<Stats, "subscribers" | "views" | "videoCount">) =>
    stats && start ? stats[key] - start[key] : null;

  return (
    <div className="space-y-4">
      <SectionHeading icon={Activity} title={t("stats.title")} subtitle={t("stats.subtitle")} />
      <HonestNote textKey="stats.honest" />

      {configured && stats ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <Badge variant={failed ? "danger" : "success"} className="gap-1.5">
              <span className={failed ? "bg-danger size-1.5 rounded-full" : "bg-success size-1.5 animate-pulse rounded-full"} />
              {failed ? t("stats.error") : t("stats.auto")}
            </Badge>
            {lastUpdate ? <span className="text-muted-foreground">{t("stats.updated", { t: lastUpdate })}</span> : null}
            {start ? <span className="text-muted-foreground">({t("stats.since")})</span> : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <BigCard icon={Users} label={t("stats.subs")} value={stats.subscribers} delta={delta("subscribers")} />
            <BigCard icon={Eye} label={t("stats.views")} value={stats.views} delta={delta("views")} />
            <BigCard icon={Clapperboard} label={t("stats.videos")} value={stats.videoCount} delta={delta("videoCount")} />
          </div>
        </>
      ) : null}

      {!configured ? (
        <>
          <SetupCard />
          <p className="text-muted-foreground text-[11px] font-semibold">{t("stats.noKey")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <CardContent className="space-y-1 p-5">
                <p className="text-2xl font-extrabold">
                  {analyticsFallback.subscribers === null ? "—" : fmtNumber(analyticsFallback.subscribers, "ar")}
                </p>
                <p className="text-muted-foreground text-[11px] font-semibold">{t("kpi.subs")}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1 p-5">
                <p className="text-2xl font-extrabold">
                  {analyticsFallback.views28 === null ? "—" : fmtCompact(analyticsFallback.views28, "ar")}
                </p>
                <p className="text-muted-foreground text-[11px] font-semibold">
                  {t("kpi.views28")} ({t("kpi.views28.sub")})
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
