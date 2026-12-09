"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutList } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { settingsTexts } from "@/components/settings/texts";
import { HIDEABLE_PAGES, PAGES_COOKIE, serializeHiddenPages } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * Show or hide a page in the side menu.
 *
 * The choice is a cookie, like the language and the collapsed menu: written here, read by
 * the layout on the server, so the menu is already right on the next paint. Hiding only
 * takes the page out of the menu; opening its link still works.
 */
export function PagesSection({ hidden }: { hidden: string[] }) {
  const { t, lang } = usePrefs();
  const x = settingsTexts[lang];
  const router = useRouter();
  const [off, setOff] = useState<string[]>(hidden);

  const toggle = useCallback(
    (href: string) => {
      setOff((current) => {
        const next = current.includes(href) ? current.filter((item) => item !== href) : [...current, href];
        // Remembered exactly like the language and the collapsed menu.
        document.cookie = `${PAGES_COOKIE}=${serializeHiddenPages(next)}; path=/; max-age=31536000; samesite=lax`;
        return next;
      });
      // The menu lives in the layout, so the server has to render again to drop the row.
      router.refresh();
    },
    [router],
  );

  return (
    <Card>
      <CardContent className="space-y-2 p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          <LayoutList className="text-brand size-4" /> {x.pagesTitle}
        </h2>
        <p className="text-muted-foreground text-xs leading-relaxed">{x.pagesBody}</p>
        <div className="space-y-1 pt-1">
          {HIDEABLE_PAGES.map((page) => {
            const shown = !off.includes(page.href);
            const label = t(page.key);
            const Icon = page.icon;
            return (
              <div
                key={page.href}
                className="flex items-center gap-3 rounded-xl border border-border/70 px-3 py-2"
              >
                <Icon className="text-muted-foreground size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate text-xs font-semibold">{label}</span>
                <span
                  className={cn(
                    "shrink-0 text-[10px] font-bold",
                    shown ? "text-muted-foreground" : "text-warning",
                  )}
                >
                  {shown ? x.pagesVisible : x.pagesHidden}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={shown}
                  aria-label={label}
                  onClick={() => toggle(page.href)}
                  className={cn(
                    "relative h-5 w-9 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                    shown ? "bg-brand" : "bg-muted-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-4 rounded-full bg-white shadow transition-[inset-inline-start] duration-150",
                      shown ? "start-4.5" : "start-0.5",
                    )}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
