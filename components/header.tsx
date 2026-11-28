"use client";

import { ExternalLink, Film, Languages, Moon, RefreshCw, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/lib/format";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/parse";

const NAV = [
  { href: "#money", key: "money.title" },
  { href: "#trends", key: "trends.title" },
  { href: "#audience", key: "aud.title" },
  { href: "#topics", key: "topics.title" },
  { href: "#videos", key: "videos.title" },
  { href: "#competitors", key: "comp.title" },
] as const;

export function Header({
  data,
  lang,
  t,
  sheetUrl,
  refreshing,
  onRefresh,
  onToggleLang,
  onToggleTheme,
}: {
  data: DashboardData;
  lang: Lang;
  t: Translate;
  sheetUrl: string;
  refreshing: boolean;
  onRefresh: () => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}) {
  const source = data.meta.source;
  const sourceLabel =
    source === "live" ? t("source.live") : source === "mixed" ? t("source.mixed") : t("source.snapshot");

  return (
    <header className="bg-background/80 sticky top-0 z-40 border-b border-border/70 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex items-center gap-3 py-3">
          <div className="relative grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-[#8b5cf6] text-white shadow-lg shadow-brand/25">
            <Film className="size-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="truncate text-base font-extrabold leading-tight sm:text-lg">
                {t("app.channel")}
              </h1>
              <Badge
                variant={source === "live" ? "success" : source === "mixed" ? "warning" : "outline"}
                className="gap-1.5"
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    source === "live" ? "bg-success" : source === "mixed" ? "bg-warning" : "bg-muted-foreground",
                  )}
                />
                {sourceLabel}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-0.5 truncate text-[11px] sm:text-xs">
              {t("app.title")}
              <span className="mx-1.5 opacity-40">·</span>
              {t("header.updated")} {fmtDate(data.metrics.updatedAt, lang)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <Button variant="outline" size="sm" onClick={onRefresh} disabled={refreshing} aria-label={t("header.refresh")}>
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
              <span className="hidden sm:inline">{refreshing ? t("header.refreshing") : t("header.refresh")}</span>
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onToggleTheme} aria-label={t("header.theme.toDark")}>
              <Sun className="hidden size-4 dark:block" />
              <Moon className="size-4 dark:hidden" />
            </Button>
            <Button variant="secondary" size="sm" onClick={onToggleLang} className="gap-1.5">
              <Languages className="size-3.5" />
              <span>{t("header.lang")}</span>
            </Button>
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t("header.openSheet")}
              className="text-muted-foreground hover:text-foreground hidden size-8 place-items-center rounded-full transition-colors sm:grid"
            >
              <ExternalLink className="size-4" />
            </a>
          </div>
        </div>

        <nav className="scrollbar-thin hidden items-center gap-1 overflow-x-auto pb-2 md:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              {t(item.key)}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
