"use client";

import { Loader2 } from "lucide-react";
import { usePrefs } from "@/components/prefs";

/** Shown in the content area while a page's data is still loading. */
export default function Loading() {
  const { t } = usePrefs();
  return (
    <div className="space-y-4">
      <div className="border-border bg-card flex items-center gap-3 rounded-2xl border p-4">
        <Loader2 className="text-brand size-4 animate-spin" />
        <p className="text-muted-foreground text-xs font-semibold">{t("nav.loading")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton-pulse bg-muted h-24 rounded-2xl" />
        ))}
      </div>
      <div className="skeleton-pulse bg-muted h-40 rounded-2xl" />
      <div className="skeleton-pulse bg-muted h-64 rounded-2xl" />
    </div>
  );
}
