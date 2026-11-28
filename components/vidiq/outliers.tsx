"use client";

import { Rocket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { HonestNote, Thumb } from "@/components/vidiq/score";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { OutlierRow } from "@/lib/vidiq";

export interface SheetOutlier {
  title: string;
  views: number;
  kind: "short" | "long" | "other";
  multiple: number;
}

function multipleBadge(multiple: number, t: (k: "out.multiple") => string) {
  const variant = multiple >= 3 ? "success" : multiple >= 1.5 ? "default" : "secondary";
  return (
    <Badge variant={variant} className="shrink-0 gap-1">
      {fmtMultiplierLocal(multiple)} {t("out.multiple")}
    </Badge>
  );
}

function fmtMultiplierLocal(multiple: number) {
  return `×${multiple}`;
}

function Row({ row }: { row: OutlierRow }) {
  const { lang, t } = usePrefs();
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Thumb title={row.video.title} />
      <div className="min-w-0 flex-1">
        <a
          href={`https://www.youtube.com/watch?v=${row.video.id}`}
          target="_blank"
          rel="noreferrer"
          className="hover:text-brand block truncate text-xs font-bold sm:text-sm"
        >
          {row.video.title}
        </a>
        <p className="text-muted-foreground truncate text-[11px]">
          {row.video.channelTitle}
          {row.isShort ? (
            <Badge variant="secondary" className="ms-1.5">
              {t("out.short")}
            </Badge>
          ) : null}
        </p>
      </div>
      <div className="shrink-0 text-end">
        <p className="text-xs font-extrabold">{fmtCompact(row.video.views, lang)}</p>
        <p className="text-muted-foreground text-[10px]">
          {fmtNumber(row.viewsPerDay, lang)} {t("kw.table.vpd")}
        </p>
      </div>
      {multipleBadge(row.multiple, t)}
    </div>
  );
}

export function OutliersBoard({
  configured,
  own,
  nicheRows,
  sheetRows,
}: {
  configured: boolean;
  own: { rows: OutlierRow[]; medianViews: number } | null;
  nicheRows: OutlierRow[];
  sheetRows: { rows: SheetOutlier[]; median: number } | null;
}) {
  const { lang, t } = usePrefs();
  return (
    <div className="space-y-4">
      <SectionHeading icon={Rocket} title={t("out.title")} subtitle={t("out.subtitle")} />
      <HonestNote textKey={configured ? "out.honest" : "out.fromSheet"} />
      {!configured ? <SetupCard /> : null}

      {own ? (
        <>
          <p className="text-muted-foreground text-[11px] font-semibold">
            {t("out.medianNote", { n: fmtCompact(own.medianViews, lang) })}
          </p>
          <h3 className="text-sm font-extrabold">{t("out.own")}</h3>
          <Card>
            <CardContent className="divide-y divide-border/60 p-0">
              {own.rows.length === 0 ? (
                <p className="text-muted-foreground px-4 py-6 text-center text-xs">{t("out.empty")}</p>
              ) : (
                own.rows.slice(0, 15).map((row) => <Row key={row.video.id} row={row} />)
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {sheetRows ? (
        <>
          <p className="text-muted-foreground text-[11px] font-semibold">
            {t("out.medianNote", { n: fmtCompact(sheetRows.median, lang) })}
          </p>
          <Card>
            <CardContent className="divide-y divide-border/60 p-0">
              {sheetRows.rows.length === 0 ? (
                <p className="text-muted-foreground px-4 py-6 text-center text-xs">{t("out.empty")}</p>
              ) : (
                sheetRows.rows.map((row) => (
                  <div key={row.title} className="flex items-center gap-3 px-4 py-3">
                    <Thumb title={row.title} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold sm:text-sm">{row.title}</p>
                      <p className="text-muted-foreground text-[11px]">
                        {row.kind === "short" ? t("videos.short") : row.kind === "long" ? t("videos.longOne") : "—"}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs font-extrabold">{fmtCompact(row.views, lang)}</p>
                    {multipleBadge(row.multiple, t)}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {nicheRows.length > 0 ? (
        <>
          <h3 className="text-sm font-extrabold">{t("out.niche")}</h3>
          <Card>
            <CardContent className="divide-y divide-border/60 p-0">
              {nicheRows.map((row) => (
                <Row key={row.video.id} row={row} />
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
