"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { usePrefs } from "@/components/prefs";

/**
 * Shows a loading bar the moment an internal link is clicked and hides it when
 * the new route renders. Pages on this dashboard are server-rendered and can
 * take a few seconds, so without this a click looks like nothing happened.
 */
export function NavProgress() {
  const pathname = usePathname();
  const { t } = usePrefs();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      if (anchor.getAttribute("target") === "_blank") return;
      const [target] = href.split(/[?#]/);
      if (target === pathname) return;
      setPending(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  // A finished navigation re-renders this component with the new pathname.
  useEffect(() => {
    setPending(false);
  }, [pathname]);

  // Never leave the bar up if the navigation is cancelled or fails.
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(false), 20000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  if (!pending) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden">
        <div className="nav-progress-bar bg-brand h-full rounded-full" />
      </div>
      <div className="bg-background/90 border-border text-muted-foreground fixed start-1/2 top-3 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-lg rtl:translate-x-1/2">
        <Loader2 className="text-brand size-3.5 animate-spin" />
        {t("nav.loading")}
      </div>
    </>
  );
}
