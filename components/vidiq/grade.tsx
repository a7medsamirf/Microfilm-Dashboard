"use client";

import { grade } from "@/lib/grade";
import { cn } from "@/lib/utils";

/**
 * The score bar: same red-to-yellow-to-green scale as the pills, with the number printed
 * next to it. Used wherever a score has a bar instead of a pill.
 */
export function GradeBar({ value, max = 100, className }: { value: number; max?: number; className?: string }) {
  const g = grade(value, max);
  return (
    <div
      data-slot="grade-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(g.value)}
      className={cn("bg-muted relative h-2 w-full overflow-hidden rounded-full", className)}
    >
      <div
        data-slot="grade-bar-fill"
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${g.pct}%`, backgroundColor: g.color }}
      />
    </div>
  );
}

/** A label, its graded bar and the number, in one row. */
export function GradeRow({
  label,
  value,
  max = 100,
  suffix,
}: {
  label: string;
  value: number;
  max?: number;
  suffix?: string;
}) {
  const g = grade(value, max);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px] font-semibold">
        <span>{label}</span>
        <span className="tabular-nums" style={{ color: g.color }}>
          {Math.round(g.value)}
          {suffix ?? `/${max}`}
        </span>
      </div>
      <GradeBar value={value} max={max} />
    </div>
  );
}

/** A small inline number on the same scale, for table cells. */
export function GradeChip({
  value,
  max = 100,
  suffix,
  className,
}: {
  value: number;
  max?: number;
  suffix?: string;
  className?: string;
}) {
  const g = grade(value, max);
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-lg px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums",
        className,
      )}
      style={{ color: g.color, backgroundColor: g.tint, border: `1px solid ${g.border}` }}
    >
      {Math.round(g.value)}
      {suffix ?? ""}
    </span>
  );
}
