"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  Award,
  BarChart3,
  FileSearch,
  FlaskConical,
  Film,
  Gauge,
  Languages,
  KanbanSquare,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Sun,
  Siren,
  Trophy,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { NavProgress } from "@/components/nav-progress";
import { ChannelSwitcher } from "@/components/channel-switcher";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/components/prefs";

const NAV = [
  { href: "/", key: "nav.home", icon: LayoutDashboard },
  { href: "/pipeline", key: "nav.pipeline", icon: KanbanSquare },
  { href: "/keywords", key: "nav.keywords", icon: Search },
  { href: "/experiments", key: "nav.experiments", icon: FlaskConical },
  { href: "/ideas", key: "nav.ideas", icon: Lightbulb },
  { href: "/outliers", key: "nav.outliers", icon: Rocket },
  { href: "/alerts", key: "nav.alerts", icon: Siren },
  { href: "/competitors", key: "nav.competitors", icon: Trophy },
  { href: "/seo", key: "nav.seo", icon: Gauge },
  { href: "/stats", key: "nav.stats", icon: Activity },
  { href: "/achievements", key: "nav.achievements", icon: Award },
  { href: "/video", key: "nav.video", icon: FileSearch },
  { href: "/studio", key: "nav.studio", icon: BarChart3 },
  { href: "/settings", key: "nav.settings", icon: Settings },
] as const;

function NavItems({ onNavigate, compact = false }: { onNavigate?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  const { t } = usePrefs();
  return (
    <nav className={cn("flex flex-col gap-1 p-3", compact && "px-2")}>
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        const label = t(item.key);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={compact ? label : undefined}
            title={compact ? label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
              compact && "justify-center px-0",
              active
                ? "bg-brand/12 text-brand"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {compact ? null : <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = usePrefs();
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5 px-4 py-4", compact && "justify-center px-0")}
      title={compact ? t("app.channel") : undefined}
    >
      <span className="relative grid size-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-[#8b5cf6] text-white shadow-lg shadow-brand/25">
        <Film className="size-4.5" />
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span className="block truncate text-sm font-extrabold leading-tight">{t("app.channel")}</span>
          <span className="text-muted-foreground block truncate text-[11px]">{t("app.title")}</span>
        </span>
      )}
    </Link>
  );
}

export function AppShell({
  children,
  navCollapsed = false,
}: {
  children: React.ReactNode;
  /** The side menu's state from the last visit, read from the `nav` cookie on the server. */
  navCollapsed?: boolean;
}) {
  const { t, lang, toggleLang, toggleTheme } = usePrefs();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(navCollapsed);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  // The sidebar sits on the inline-start edge, so the arrow has to point at it.
  const rtl = lang === "ar";
  const CollapseIcon = collapsed
    ? rtl
      ? PanelRightOpen
      : PanelLeftOpen
    : rtl
      ? PanelRightClose
      : PanelLeftClose;

  const toggleNav = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      // Remembered between visits; the layout reads it back so the page never paints the wrong width.
      document.cookie = `nav=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetch("/api/refresh", { method: "POST", cache: "no-store" });
      router.refresh();
    } catch {
      // keep last state; next visit retries
    } finally {
      window.setTimeout(() => setRefreshing(false), 700);
    }
  }, [router]);

  return (
    <div className="min-h-dvh">
      <NavProgress />
      {/* Desktop sidebar (inline-start: right in RTL) */}
      <aside
        className={cn(
          "bg-card/60 fixed inset-y-0 start-0 z-40 hidden border-e border-border/70 backdrop-blur transition-[width] duration-200 md:block",
          collapsed ? "md:w-[76px]" : "md:w-64",
        )}
      >
        <div className="flex h-full flex-col">
          <Brand compact={collapsed} />
          {collapsed ? null : (
            <div className="px-3 pb-2">
              <ChannelSwitcher />
            </div>
          )}
          <div className="scrollbar-thin flex-1 overflow-y-auto">
            <NavItems compact={collapsed} />
          </div>
          {collapsed ? null : (
            <p className="text-muted-foreground border-t border-border/60 px-4 py-3 text-[10px] leading-relaxed">
              {t("shell.tagline")}
            </p>
          )}
        </div>
      </aside>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            aria-label={t("shell.close")}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="bg-background absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col border-e border-border shadow-2xl">
            <div className="flex items-center justify-between pe-2">
              <Brand />
              <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label={t("shell.close")}>
                <X className="size-4" />
              </Button>
            </div>
            <div className="px-3 pb-2">
              <ChannelSwitcher />
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavItems onNavigate={() => setOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}

      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[margin] duration-200 md:ms-64",
          collapsed && "md:ms-[76px]",
        )}
      >
        <header className="bg-background/80 sticky top-0 z-30 border-b border-border/70 backdrop-blur-xl">
          <div className="flex items-center gap-2 px-4 py-2.5 sm:px-6">
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden md:inline-flex"
              onClick={toggleNav}
              aria-label={t(collapsed ? "shell.expand" : "shell.collapse")}
              aria-expanded={!collapsed}
              title={t(collapsed ? "shell.expand" : "shell.collapse")}
            >
              <CollapseIcon className="size-4.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setOpen(true)}
              aria-label={t("shell.menu")}
            >
              <Menu className="size-4.5" />
            </Button>
            <div className="min-w-0 flex-1 md:hidden">
              <ChannelSwitcher />
            </div>
            <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
              <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} aria-label={t("header.refresh")}>
                <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
                <span className="hidden sm:inline">{refreshing ? t("header.refreshing") : t("header.refresh")}</span>
              </Button>
              <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label={t("header.theme.toDark")}>
                <Sun className="hidden size-4 dark:block" />
                <Moon className="size-4 dark:hidden" />
              </Button>
              <Button variant="secondary" size="sm" onClick={toggleLang} className="gap-1.5">
                <Languages className="size-3.5" />
                <span>{t("header.lang")}</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}
