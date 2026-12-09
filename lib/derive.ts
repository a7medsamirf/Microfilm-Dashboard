import type { DashboardData, LogRow, ThresholdRow } from "./types";
import { EARLY_HOURS, EARLY_SUBS, FULL_HOURS, FULL_SUBS } from "./goals";

// The goals live in lib/goals.ts, one visible place to edit. Re-exported so the pages
// keep importing them from here.
export { EARLY_HOURS, EARLY_SUBS, FULL_HOURS, FULL_SUBS };

/** 28-day periods in a year (365 / 28). */
export const PERIODS_PER_YEAR = 365 / 28;

export function threshold(data: DashboardData, key: ThresholdRow["key"]): ThresholdRow | null {
  return data.thresholds.find((row) => row.key === key) ?? null;
}

export function hoursTarget(data: DashboardData): { value: number | null; estimated: boolean } {
  const row = threshold(data, "hours_12m");
  if (row && row.current !== null) return { value: row.current, estimated: false };
  const projected = threshold(data, "projection")?.current ?? null;
  if (projected !== null) return { value: projected, estimated: true };
  const pace = data.metrics.hours28;
  if (pace !== null) return { value: Math.round(pace * PERIODS_PER_YEAR), estimated: true };
  return { value: null, estimated: true };
}

/** 28-day pace for monetization: long-form hours only when known, otherwise total (flagged). */
export function paceHours(data: DashboardData): { value: number | null; longForm: boolean } {
  const long = data.metrics.hoursLong28 ?? null;
  if (long !== null) return { value: long, longForm: true };
  return { value: data.metrics.hours28, longForm: false };
}

export function paceNeeded(hours: number): number {
  return Math.round((hours / PERIODS_PER_YEAR) * 10) / 10;
}

export function deltaOf(log: LogRow[], key: keyof Omit<LogRow, "date" | "dateISO">): number | null {
  if (log.length < 2) return null;
  const last = log[log.length - 1][key];
  const prev = log[log.length - 2][key];
  if (typeof last !== "number" || typeof prev !== "number") return null;
  return last - prev;
}

export function series(log: LogRow[], key: keyof Omit<LogRow, "date" | "dateISO">): (number | null)[] {
  return log.map((row) => row[key]);
}

export function monthsToTarget(current: number | null, target: number, pacePer28: number | null): number | null {
  if (current === null || pacePer28 === null || pacePer28 <= 0) return null;
  const remaining = target - current;
  if (remaining <= 0) return 0;
  const periods = remaining / pacePer28;
  return Math.max(1, Math.ceil((periods * 28) / 30.4));
}
