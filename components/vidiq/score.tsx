"use client";

import { cn } from "@/lib/utils";
import { usePrefs } from "@/components/prefs";

/** 0-100 score pill: green >= 67, amber >= 34, red below. */
export function ScorePill({ value, label }: { value: number; label: string }) {
  const tone =
    value >= 67 ? "bg-success/12 text-success" : value >= 34 ? "bg-warning/14 text-warning" : "bg-danger/12 text-danger";
  return (
    <div className="flex flex-col items-center gap-1">
      <span className={cn("grid size-14 place-items-center rounded-2xl text-lg font-extrabold", tone)}>
        {value}
      </span>
      <span className="text-muted-foreground text-[11px] font-semibold">{label}</span>
    </div>
  );
}

export function HonestNote({ textKey }: { textKey: Parameters<ReturnType<typeof usePrefs>["t"]>[0] }) {
  const { t } = usePrefs();
  return (
    <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">
      {t(textKey)}
    </p>
  );
}

export function Thumb({ title }: { title: string }) {
  return (
    <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg text-sm font-extrabold">
      {title.trim().charAt(0) || "؟"}
    </span>
  );
}
