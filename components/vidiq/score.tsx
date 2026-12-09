"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/components/prefs";
import { grade } from "@/lib/grade";

/**
 * 0-100 score pill on the shared colour scale: red at 0, amber at 50, green at 100.
 * The number is always inside the pill, so the colour never has to be read alone.
 */
export function ScorePill({ value, label }: { value: number; label: string }) {
  const g = grade(value);
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className="grid size-14 place-items-center rounded-2xl text-lg font-extrabold tabular-nums"
        style={{ color: g.color, backgroundColor: g.tint, border: `1px solid ${g.border}` }}
      >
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

/**
 * Real YouTube thumbnail with the letter avatar as the fallback, so a blocked
 * image or an offline preview never leaves an empty box.
 */
export function VideoThumb({
  id,
  title,
  thumbnail,
  className,
}: {
  id: string;
  title: string;
  /** URL from the API; when missing we build YouTube's own thumbnail URL. */
  thumbnail?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = thumbnail || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  return (
    <span
      className={cn(
        "bg-muted text-muted-foreground relative grid aspect-video w-full shrink-0 place-items-center overflow-hidden rounded-lg text-sm font-extrabold",
        className,
      )}
    >
      {failed || !src ? (
        title.trim().charAt(0) || "؟"
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      )}
    </span>
  );
}

export function Thumb({ title }: { title: string }) {
  return (
    <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg text-sm font-extrabold">
      {title.trim().charAt(0) || "؟"}
    </span>
  );
}
