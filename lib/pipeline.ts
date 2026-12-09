/**
 * The production pipeline: one card per film, moved from idea to uploaded.
 * Pure types and helpers only; the store and the API live in lib/store.ts and
 * app/api/pipeline.
 */
export const STAGES = ["idea", "script", "voice", "edit", "uploaded"] as const;
export type Stage = (typeof STAGES)[number];

export interface PipelineCard {
  id: string;
  /** The film, as he names it. */
  film: string;
  note?: string;
  stage: Stage;
  /** Demand score 0-100 from a keyword analysis, when he has one. */
  demand: number | null;
  /** The keyword the idea came from, so the search can be repeated. */
  keyword?: string;
  /** Set once the video exists: the stats page and YouTube both link from it. */
  videoId?: string;
  createdAt: string;
  updatedAt: string;
  /** When the card entered its current column, so a stuck card can show its age. */
  movedAt: string;
}

export interface PipelineDoc {
  cards: PipelineCard[];
  updatedAt: string;
}

/** Cards that have sat in the same column this long are called out. */
export const STUCK_DAYS = 7;

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function stageOf(value: unknown): Stage {
  return isStage(value) ? value : "idea";
}

export function clampDemand(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Accepts a full YouTube link, a Shorts link, a youtu.be link, or a bare id. */
export function parseVideoId(input: string | undefined): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  const query = raw.match(/[?&]v=([A-Za-z0-9_-]{11})/);
  if (query) return query[1];
  const short = raw.match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
  if (short) return short[1];
  const shorts = raw.match(/shorts\/([A-Za-z0-9_-]{11})/);
  if (shorts) return shorts[1];
  return /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : "";
}

export function daysInStage(card: PipelineCard, now = Date.now()): number {
  const at = new Date(card.movedAt || card.updatedAt).getTime();
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.floor((now - at) / 86400_000));
}

export function isStuck(card: PipelineCard, now = Date.now()): boolean {
  return card.stage !== "uploaded" && daysInStage(card, now) >= STUCK_DAYS;
}

export function nextStage(stage: Stage): Stage | null {
  const i = STAGES.indexOf(stage);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1] : null;
}

export function prevStage(stage: Stage): Stage | null {
  const i = STAGES.indexOf(stage);
  return i > 0 ? STAGES[i - 1] : null;
}

/**
 * A new card from whatever the form (or the keyword page) sent, or null when unusable.
 * The id is passed in by the caller, so this module stays free of node imports and can
 * run in the browser too.
 */
export function newCard(input: unknown, id: string): PipelineCard | null {
  const row = (input ?? {}) as Record<string, unknown>;
  const film = typeof row.film === "string" ? row.film.trim().slice(0, 120) : "";
  if (!film) return null;
  const now = new Date().toISOString();
  return {
    id,
    film,
    note: typeof row.note === "string" && row.note.trim() ? row.note.trim().slice(0, 300) : undefined,
    stage: stageOf(row.stage),
    demand: clampDemand(row.demand),
    keyword: typeof row.keyword === "string" && row.keyword.trim() ? row.keyword.trim().slice(0, 120) : undefined,
    videoId: parseVideoId(typeof row.videoId === "string" ? row.videoId : undefined) || undefined,
    createdAt: now,
    updatedAt: now,
    movedAt: now,
  };
}
