"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Filter, Rocket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, VideoThumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";
import { findOutliers, type OutlierRow, type OutlierVideo } from "@/lib/vidiq";
import { VideoStats } from "@/components/vidiq/video-stats";

export interface OutlierGroup {
  id: string;
  title: string;
  own: boolean;
  videos: OutlierVideo[];
}

export interface SheetOutlier {
  title: string;
  views: number;
  kind: "short" | "long" | "other";
  multiple: number;
}

type SortKey = "multiple" | "vph" | "views";
type KindKey = "all" | "short" | "long";
type WindowKey = 0 | 30 | 90 | 365;

const WINDOWS: WindowKey[] = [0, 30, 90, 365];
const WINDOW_LABEL: Record<WindowKey, "out.wAll" | "out.w30" | "out.w90" | "out.w365"> = {
  0: "out.wAll",
  30: "out.w30",
  90: "out.w90",
  365: "out.w365",
};
const MINS: { sec: number; key: string }[] = [
  { sec: 0, key: "out.minAll" },
  { sec: 60, key: "out.min1" },
  { sec: 180, key: "out.min3" },
  { sec: 480, key: "out.min8" },
];

function multipleVariant(multiple: number) {
  return multiple >= 3 ? "success" : multiple >= 1.5 ? "default" : "secondary";
}

function Row({
  row,
  lang,
  t,
  own,
}: {
  row: OutlierRow;
  lang: "ar" | "en";
  own: boolean;
  t: (k: "out.multiple" | "out.short" | "out.vph" | "out.days") => string;
}) {
  return (
    <div className="flex items-start gap-3 px-3 py-2.5 sm:px-4">
      <VideoThumb
        id={row.video.id}
        title={row.video.title}
        thumbnail={row.video.thumbnail}
        className="w-20 sm:w-24"
      />
      <div className="min-w-0 flex-1">
        {own ? (
          <Link
            href={`/outliers/${row.video.id}`}
            className="hover:text-brand block truncate text-xs font-bold sm:text-sm"
            title={row.video.title}
          >
            {row.video.title}
          </Link>
        ) : (
          <a
            href={`https://www.youtube.com/watch?v=${row.video.id}`}
            target="_blank"
            rel="noreferrer"
            className="hover:text-brand block truncate text-xs font-bold sm:text-sm"
          >
            {row.video.title}
          </a>
        )}
        <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
          <Badge variant={multipleVariant(row.multiple)} className="shrink-0 gap-1" dir="auto">
            ×{fmtNumber(row.multiple, lang, row.multiple >= 10 ? 0 : 1)} {t("out.multiple")}
          </Badge>
          <span dir="auto">{fmtCompact(row.video.views, lang)}</span>
          <span dir="auto">
            {fmtNumber(row.viewsPerHour, lang)} {t("out.vph")}
          </span>
          <span dir="auto">
            {fmtNumber(row.ageDays, lang, 0)} {t("out.days")}
          </span>
          {row.isShort ? (
            <Badge variant="secondary" className="px-1.5 py-0" dir="auto">
              {t("out.short")}
            </Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OutliersBoard({
  configured,
  groups,
  sheetRows,
  mock,
  perChannel,
}: {
  configured: boolean;
  groups: OutlierGroup[];
  sheetRows: { rows: SheetOutlier[]; median: number } | null;
  mock: boolean;
  perChannel: number;
}) {
  const { lang, t } = usePrefs();
  const [kind, setKind] = useState<KindKey>("all");
  const [window, setWindow] = useState<WindowKey>(0);
  const [minSec, setMinSec] = useState(0);
  const [sort, setSort] = useState<SortKey>("multiple");
  const [open, setOpen] = useState<string | null>(null);

  const computed = useMemo(
    () =>
      groups.map((g) => {
        const result = findOutliers(g.videos, { kind, sinceDays: window, minSec });
        const rows = [...result.rows].sort((a, b) =>
          sort === "views"
            ? b.video.views - a.video.views
            : sort === "vph"
              ? b.viewsPerHour - a.viewsPerHour
              : b.multiple - a.multiple,
        );
        return { ...g, rows, medianViews: result.medianViews, considered: result.considered };
      }),
    [groups, kind, window, minSec, sort],
  );

  const total = computed.reduce((s, g) => s + g.considered, 0);

  const seg = <T extends string | number>(value: T, current: T, label: string, set: (v: T) => void) => (
    <Button key={String(value)} size="sm" variant={current === value ? "default" : "outline"} onClick={() => set(value)}>
      {label}
    </Button>
  );

  if (!configured) {
    return (
      <div className="space-y-4">
        <SectionHeading icon={Rocket} title={t("out.title")} subtitle={t("out.subtitle")} />
        <SetupCard />
        {sheetRows ? (
          <Card>
            <CardContent className="space-y-2 p-4">
              <p className="text-muted-foreground text-xs">{t("out.fromSheet")}</p>
              <p className="text-xs font-semibold">{t("out.medianNote", { n: fmtNumber(sheetRows.median, lang) })}</p>
              <ul className="divide-y divide-border/60">
                {sheetRows.rows.slice(0, 12).map((r) => (
                  <li key={r.title} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-semibold">{r.title}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {fmtCompact(r.views, lang)} · ×{fmtNumber(r.multiple, lang, 1)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
        <VideoStats />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <SectionHeading icon={Rocket} title={t("out.title")} subtitle={t("out.subtitle")} />
        {mock ? <Badge variant="warning">{t("out.mockNote")}</Badge> : null}
      </div>

      <Card>
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Filter className="text-brand size-3.5" /> {t("out.filters")}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground w-16 shrink-0 text-[11px] font-semibold">{t("out.kind")}</span>
              {seg<KindKey>("all", kind, t("out.kindAll"), setKind)}
              {seg<KindKey>("long", kind, t("out.long"), setKind)}
              {seg<KindKey>("short", kind, t("out.shorts"), setKind)}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground w-16 shrink-0 text-[11px] font-semibold">{t("out.window")}</span>
              {WINDOWS.map((w) => seg<WindowKey>(w, window, t(WINDOW_LABEL[w]), setWindow))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground w-16 shrink-0 text-[11px] font-semibold">{t("out.minLen")}</span>
              {MINS.map((m) => seg<number>(m.sec, minSec, t(m.key as "out.minAll"), setMinSec))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground w-16 shrink-0 text-[11px] font-semibold">{t("out.sort")}</span>
              {seg<SortKey>("multiple", sort, t("out.byMultiple"), setSort)}
              {seg<SortKey>("vph", sort, t("out.byVph"), setSort)}
              {seg<SortKey>("views", sort, t("out.byViews"), setSort)}
            </div>
          </div>
          <p className="text-muted-foreground border-t border-border/60 pt-2 text-[11px] leading-relaxed">
            {t("out.uploadsNote", { n: perChannel })} {t("out.quota")}
          </p>
        </CardContent>
      </Card>

      {total === 0 ? <p className="text-muted-foreground text-sm">{t("out.empty")}</p> : null}

      {computed.map((g) => {
        const isOpen = open === g.id;
        const rows = isOpen ? g.rows : g.rows.slice(0, 6);
        return (
          <Card key={g.id}>
            <CardContent className="space-y-2 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-extrabold">
                  {g.own ? t("out.ownGroup") : g.title}
                  {g.own ? <span className="text-muted-foreground ms-2 text-[11px] font-semibold">{g.title}</span> : null}
                </h3>
                <p className="text-muted-foreground text-[11px]">
                  {t(g.own ? "out.medianNote" : "out.medianChannel", { n: fmtNumber(g.medianViews, lang) })} ·{" "}
                  {t("out.considered", { n: g.considered })}
                </p>
              </div>
              {rows.length ? (
                <div className="divide-y divide-border/60">
                  {rows.map((row) => (
                    <Row key={row.video.id} row={row} lang={lang} t={t} own={g.own} />
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-xs">{t("out.empty")}</p>
              )}
              {g.rows.length > 6 ? (
                <Button size="sm" variant="ghost" onClick={() => setOpen(isOpen ? null : g.id)}>
                  <ChevronDown className={isOpen ? "size-3.5 rotate-180" : "size-3.5"} />
                  {isOpen ? t("out.showLess") : t("out.showAll", { n: g.rows.length })}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        );
      })}

      <VideoStats />

      <HonestNote textKey="out.honest" />
    </div>
  );
}
