"use client";

import { ExternalLink, Info, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fmtDate } from "@/lib/format";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/parse";

export function Footer({
  data,
  lang,
  t,
  sheetUrl,
  kind = "sheet",
}: {
  data: DashboardData;
  lang: Lang;
  t: Translate;
  sheetUrl: string;
  /** The sheet link is only honest when the numbers actually came from the sheet. */
  kind?: "analytics" | "sheet";
}) {
  return (
    <footer className="space-y-4 pb-8">
      {data.notes.length > 0 ? (
        <Card className="p-4">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-bold">
              <Info className="text-muted-foreground size-4" />
              {t("footer.notes")}
              <span className="bg-muted text-muted-foreground rounded-full px-1.5 text-[10px]">{data.notes.length}</span>
            </summary>
            <ul className="text-muted-foreground mt-3 space-y-2 text-[11px] leading-relaxed">
              {data.notes.map((note, index) => (
                <li key={index} className="border-border/70 border-s-2 ps-2.5" dir="auto">
                  {note}
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : null}

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{t("footer.source")}:</span>
          {kind === "analytics" ? (
            <span className="text-brand font-semibold">{t("footer.analytics")}</span>
          ) : (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="text-brand inline-flex items-center gap-1 font-semibold hover:underline"
            >
              {t("footer.sheet")}
              <ExternalLink className="size-3" />
            </a>
          )}
          <span className="opacity-40">·</span>
          <span>{fmtDate(data.metrics.updatedAt, lang)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <RefreshCw className="size-3" />
          <span>{t("footer.auto")}</span>
        </div>
      </div>
    </footer>
  );
}
