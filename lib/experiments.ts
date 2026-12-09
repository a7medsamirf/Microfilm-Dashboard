/**
 * The A/B log: one record per test he ran on a video, which variant won, and what the CTR
 * did. Then a patterns view that counts how often each title shape and each thumbnail type
 * came out on top.
 *
 * Pure functions only. The shape classification is a heuristic on the Arabic wording, and
 * the UI says so: it groups titles by the thing he actually varies, it does not judge them.
 */
import { parseVideoId } from "./pipeline";

export const TEST_KINDS = ["title", "thumbnail", "both"] as const;
export type TestKind = (typeof TEST_KINDS)[number];

export const THUMB_TYPES = ["face", "scene", "character", "graphic", "dark"] as const;
export type ThumbType = (typeof THUMB_TYPES)[number];

export const SHAPES = ["question", "numbered", "ending", "moment", "filmFirst", "short", "pipe"] as const;
export type Shape = (typeof SHAPES)[number];

export interface Variant {
  /** The exact words (or the thumbnail label) he tested. */
  label: string;
  /** Thumbnail type of this variant, when the test included thumbnails. */
  type?: ThumbType;
}

export interface Experiment {
  id: string;
  videoId: string;
  videoTitle?: string;
  kind: TestKind;
  variants: Variant[];
  /** Index into variants of the one that won. */
  winner: number;
  ctrBefore: number | null;
  ctrAfter: number | null;
  note?: string;
  /** When the test ended (his own date, not ours). */
  endedAt: string;
  createdAt: string;
}

export interface ExperimentsDoc {
  tests: Experiment[];
  updatedAt: string;
}

export const isTestKind = (v: unknown): v is TestKind =>
  typeof v === "string" && (TEST_KINDS as readonly string[]).includes(v);

export const isThumbType = (v: unknown): v is ThumbType =>
  typeof v === "string" && (THUMB_TYPES as readonly string[]).includes(v);

/** Numbers arrive as strings from the form; anything unreadable becomes null, never 0. */
export function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** Which shapes a title uses. A title can carry more than one. */
export function titleShapes(title: string): Shape[] {
  const t = (title ?? "").trim();
  if (!t) return [];
  const shapes: Shape[] = [];
  if (/[؟?]/.test(t)) shapes.push("question");
  if (/[٠-٩0-9]/.test(t)) shapes.push("numbered");
  if (/نهاي/.test(t)) shapes.push("ending");
  if (/لحظة|قبل ما|قبل أن|آخر لحظة|اخر لحظة/.test(t)) shapes.push("moment");
  if (/^(ملخص|شرح|قصة)\s*(فيلم)?/.test(t)) shapes.push("filmFirst");
  if (t.length <= 45) shapes.push("short");
  if (t.includes("|")) shapes.push("pipe");
  return shapes;
}

/** The id is passed in by the caller so this module stays importable in the browser. */
export function newExperiment(input: unknown, id: string): Experiment | null {
  const row = (input ?? {}) as Record<string, unknown>;
  // A pasted link, a Shorts link or a bare id: the same parser the pipeline uses.
  const videoId = parseVideoId(typeof row.videoId === "string" ? row.videoId : undefined);
  if (!videoId) return null;
  const kind = isTestKind(row.kind) ? row.kind : "title";
  const rawVariants = Array.isArray(row.variants) ? (row.variants as unknown[]) : [];
  const variants: Variant[] = rawVariants
    .map((v) => {
      const item = (v ?? {}) as Record<string, unknown>;
      const label = typeof item.label === "string" ? item.label.trim().slice(0, 160) : "";
      const type = isThumbType(item.type) ? item.type : undefined;
      return label ? { label, ...(type ? { type } : {}) } : null;
    })
    .filter((v): v is Variant => Boolean(v));
  if (variants.length < 2) return null;
  const winner = Number(row.winner);
  if (!Number.isInteger(winner) || winner < 0 || winner >= variants.length) return null;
  const endedAt = typeof row.endedAt === "string" && row.endedAt ? row.endedAt.slice(0, 10) : new Date().toISOString().slice(0, 10);
  return {
    id,
    videoId,
    videoTitle: typeof row.videoTitle === "string" && row.videoTitle.trim() ? row.videoTitle.trim().slice(0, 160) : undefined,
    kind,
    variants,
    winner,
    ctrBefore: numOrNull(row.ctrBefore),
    ctrAfter: numOrNull(row.ctrAfter),
    note: typeof row.note === "string" && row.note.trim() ? row.note.trim().slice(0, 300) : undefined,
    endedAt,
    createdAt: new Date().toISOString(),
  };
}

export interface ShapeStat {
  shape: Shape;
  /** How many variants used this shape. */
  seen: number;
  /** How many of those were the winner. */
  wins: number;
  /** wins / seen, 0-100. */
  rate: number;
}

export interface ThumbStat {
  type: ThumbType;
  seen: number;
  wins: number;
  rate: number;
}

export interface Patterns {
  tests: number;
  /** Tests that carried a before/after CTR pair. */
  ctrTests: number;
  avgBefore: number | null;
  avgAfter: number | null;
  /** Average CTR change in percentage points. */
  lift: number | null;
  shapes: ShapeStat[];
  thumbs: ThumbStat[];
}

const rate = (wins: number, seen: number) => (seen === 0 ? 0 : Math.round((wins / seen) * 100));

/**
 * Counts wins per shape and per thumbnail type across every logged test.
 * A shape is "seen" once per variant that used it, and "won" when that variant won, so a
 * shape that only ever appears in losing variants shows a low rate rather than vanishing.
 */
export function buildPatterns(tests: Experiment[]): Patterns {
  const shapeSeen = new Map<Shape, number>();
  const shapeWins = new Map<Shape, number>();
  const thumbSeen = new Map<ThumbType, number>();
  const thumbWins = new Map<ThumbType, number>();
  let ctrTests = 0;
  let before = 0;
  let after = 0;

  for (const test of tests) {
    test.variants.forEach((variant, index) => {
      const won = index === test.winner;
      if (test.kind !== "thumbnail") {
        for (const shape of titleShapes(variant.label)) {
          shapeSeen.set(shape, (shapeSeen.get(shape) ?? 0) + 1);
          if (won) shapeWins.set(shape, (shapeWins.get(shape) ?? 0) + 1);
        }
      }
      if (test.kind !== "title" && variant.type) {
        thumbSeen.set(variant.type, (thumbSeen.get(variant.type) ?? 0) + 1);
        if (won) thumbWins.set(variant.type, (thumbWins.get(variant.type) ?? 0) + 1);
      }
    });
    if (test.ctrBefore !== null && test.ctrAfter !== null) {
      ctrTests += 1;
      before += test.ctrBefore;
      after += test.ctrAfter;
    }
  }

  const shapes: ShapeStat[] = SHAPES.map((shape) => {
    const seen = shapeSeen.get(shape) ?? 0;
    const wins = shapeWins.get(shape) ?? 0;
    return { shape, seen, wins, rate: rate(wins, seen) };
  })
    .filter((row) => row.seen > 0)
    .sort((a, b) => b.rate - a.rate || b.seen - a.seen);

  const thumbs: ThumbStat[] = THUMB_TYPES.map((type) => {
    const seen = thumbSeen.get(type) ?? 0;
    const wins = thumbWins.get(type) ?? 0;
    return { type, seen, wins, rate: rate(wins, seen) };
  })
    .filter((row) => row.seen > 0)
    .sort((a, b) => b.rate - a.rate || b.seen - a.seen);

  return {
    tests: tests.length,
    ctrTests,
    avgBefore: ctrTests ? Math.round((before / ctrTests) * 100) / 100 : null,
    avgAfter: ctrTests ? Math.round((after / ctrTests) * 100) / 100 : null,
    lift: ctrTests ? Math.round((after / ctrTests - before / ctrTests) * 100) / 100 : null,
    shapes,
    thumbs,
  };
}

/** Below this many logged tests the patterns page says the sample is too small. */
export const MIN_TESTS_FOR_PATTERNS = 5;
