/**
 * The side menu's pages, in one place.
 *
 * The shell renders this list and the settings page toggles it, so both read the same
 * array. Which pages are hidden is a cookie (PAGES_COOKIE), the same way the language
 * and the collapsed menu are remembered: the server reads it before the page paints,
 * so a hidden page never flashes in the menu.
 */
import type { ComponentType } from "react";
import {
  Activity,
  Award,
  BarChart3,
  ClipboardCheck,
  Crosshair,
  Dna,
  FileSearch,
  FlaskConical,
  Gauge,
  KanbanSquare,
  LayoutDashboard,
  Lightbulb,
  Rocket,
  Search,
  Settings,
  Siren,
  Trophy,
} from "lucide-react";
import type { Dict } from "@/lib/i18n";

export interface NavPage {
  href: string;
  /** Key in lib/i18n for the label. */
  key: keyof Dict;
  icon: ComponentType<{ className?: string }>;
}

export const NAV: NavPage[] = [
  { href: "/", key: "nav.home", icon: LayoutDashboard },
  { href: "/pipeline", key: "nav.pipeline", icon: KanbanSquare },
  { href: "/keywords", key: "nav.keywords", icon: Search },
  { href: "/experiments", key: "nav.experiments", icon: FlaskConical },
  { href: "/ideas", key: "nav.ideas", icon: Lightbulb },
  { href: "/opportunities", key: "nav.opportunities", icon: Crosshair },
  { href: "/outliers", key: "nav.outliers", icon: Rocket },
  { href: "/alerts", key: "nav.alerts", icon: Siren },
  { href: "/competitors", key: "nav.competitors", icon: Trophy },
  { href: "/dna", key: "nav.dna", icon: Dna },
  { href: "/seo", key: "nav.seo", icon: Gauge },
  { href: "/audit", key: "nav.audit", icon: ClipboardCheck },
  { href: "/stats", key: "nav.stats", icon: Activity },
  { href: "/achievements", key: "nav.achievements", icon: Award },
  { href: "/video", key: "nav.video", icon: FileSearch },
  { href: "/studio", key: "nav.studio", icon: BarChart3 },
  { href: "/settings", key: "nav.settings", icon: Settings },
];

export const PAGES_COOKIE = "pages";

/**
 * Home is the dashboard itself, and settings is where this list lives, so neither can be
 * hidden: a menu with no way back to the switch would be a dead end.
 */
const PINNED = ["/", "/settings"];

/** The pages the settings page offers a switch for. */
export const HIDEABLE_PAGES: NavPage[] = NAV.filter((page) => !PINNED.includes(page.href));

const HIDEABLE = new Set(HIDEABLE_PAGES.map((page) => page.href));

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Cookie value to a list of hidden hrefs, keeping only pages this build actually has. */
export function parseHiddenPages(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const href = decode(part.trim());
    if (HIDEABLE.has(href)) seen.add(href);
  }
  return [...seen];
}

/** The list back to a cookie value, so only real pages are ever stored. */
export function serializeHiddenPages(hidden: string[]): string {
  return [...new Set(hidden.filter((href) => HIDEABLE.has(href)))]
    .map((href) => encodeURIComponent(href))
    .join(",");
}
