import * as React from "react";
import { cn } from "@/lib/utils";

export function Progress({
  value,
  className,
  indicatorClassName,
  style,
}: {
  value: number;
  className?: string;
  indicatorClassName?: string;
  style?: React.CSSProperties;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn("bg-muted relative h-2 w-full overflow-hidden rounded-full", className)}
      style={style}
    >
      <div
        data-slot="progress-indicator"
        className={cn("bg-brand h-full rounded-full transition-[width] duration-700 ease-out", indicatorClassName)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
