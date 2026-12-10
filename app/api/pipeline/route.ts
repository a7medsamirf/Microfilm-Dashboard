import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readDoc, writeDoc } from "@/lib/store";
import {
  clampDemand,
  newCard,
  parseVideoId,
  stageOf,
  type PipelineCard,
  type PipelineDoc,
} from "@/lib/pipeline";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * The pipeline cards. One GET to read them, one POST that takes an action
 * (create / move / update / delete / restore) and always answers with the whole list,
 * so the board never renders a guess about what the store holds.
 */
export const dynamic = "force-dynamic";

const KEY = "pipeline";
const empty = (): PipelineDoc => ({ cards: [], updatedAt: new Date().toISOString() });

async function load(): Promise<{ doc: PipelineDoc; store: "kv" | "file" | "memory" }> {
  const { value, store } = await readDoc<PipelineDoc>(KEY);
  return { doc: value ?? empty(), store };
}

export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const { doc, store } = await load();
  return NextResponse.json({ ...doc, store }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad_body" }, { status: 400 });

  const action = String(body.action ?? "");
  const { doc, store: readFrom } = await load();
  const now = new Date().toISOString();
  let cards: PipelineCard[] = [...doc.cards];

  if (action === "create") {
    const card = newCard(body.card, randomUUID());
    if (!card) return NextResponse.json({ error: "invalid_card" }, { status: 400 });
    cards = [card, ...cards];
  } else if (action === "move") {
    const id = String(body.id ?? "");
    const stage = stageOf(body.stage);
    let touched = false;
    cards = cards.map((card) => {
      if (card.id !== id || card.stage === stage) return card;
      touched = true;
      return { ...card, stage, movedAt: now, updatedAt: now };
    });
    if (!touched) return NextResponse.json({ error: "not_found" }, { status: 404 });
  } else if (action === "update") {
    const id = String(body.id ?? "");
    const patch = (body.patch ?? {}) as Record<string, unknown>;
    let touched = false;
    cards = cards.map((card) => {
      if (card.id !== id) return card;
      touched = true;
      const next: PipelineCard = { ...card, updatedAt: now };
      if (typeof patch.film === "string" && patch.film.trim()) next.film = patch.film.trim().slice(0, 120);
      if (typeof patch.note === "string") next.note = patch.note.trim().slice(0, 300) || undefined;
      if ("demand" in patch) next.demand = clampDemand(patch.demand);
      if (typeof patch.videoId === "string") next.videoId = parseVideoId(patch.videoId) || undefined;
      return next;
    });
    if (!touched) return NextResponse.json({ error: "not_found" }, { status: 404 });
  } else if (action === "delete") {
    const id = String(body.id ?? "");
    cards = cards.filter((card) => card.id !== id);
  } else if (action === "restore") {
    // The browser keeps its own copy. If the server store came back empty (a cold
    // instance with no KV), the browser's copy is put back instead of losing his cards.
    const incoming = Array.isArray(body.cards) ? (body.cards as unknown[]) : [];
    if (doc.cards.length > 0 || incoming.length === 0) {
      return NextResponse.json({ ...doc, store: readFrom }, { headers: { "cache-control": "no-store" } });
    }
    cards = incoming.map((row) => newCard(row, randomUUID())).filter((card): card is PipelineCard => Boolean(card));
  } else {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  const store = await writeDoc<PipelineDoc>(KEY, { cards, updatedAt: now });
  return NextResponse.json({ cards, updatedAt: now, store }, { headers: { "cache-control": "no-store" } });
}
