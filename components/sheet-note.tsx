"use client";

import { Info } from "lucide-react";
import { usePrefs } from "@/components/prefs";

/** The sheet behind the home page belongs to one channel; the switcher does not change it. */
export function SheetNote() {
  const { t } = usePrefs();
  return (
    <p className="text-muted-foreground bg-muted/60 mb-4 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed">
      <Info className="mt-0.5 size-3.5 shrink-0" />
      <span>{t("chan.sheetNote")}</span>
    </p>
  );
}
