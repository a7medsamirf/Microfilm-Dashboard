import { NextRequest, NextResponse } from "next/server";
import { writeDoc } from "@/lib/store";
import {
  MAX_COMPETITORS,
  TRACKED_KEY,
  buildCompetitorRows,
  parseChannelInput,
  readTracked,
  type TrackedDoc,
} from "@/lib/competitors";
import { getChannels, resolveChannelId, ytConfigured, ytMocked } from "@/lib/youtube";
import { handleChannelId } from "@/lib/own-channel";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * The competitor channels he added himself. The list of ids is stored; the numbers are
 * read fresh (cached by lib/youtube) on every visit, because a competitor's stats are
 * exactly the thing that changes without him doing anything.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const { channels, store } = await readTracked();
  const rows = await buildCompetitorRows(channels);
  return NextResponse.json(
    { channels, rows, store, mocked: ytMocked() },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad_body" }, { status: 400 });
  const action = String(body.action ?? "");
  const { channels: current } = await readTracked();
  let channels = [...current];

  if (action === "add") {
    const parsed = parseChannelInput(String(body.input ?? ""));
    if (!parsed) return NextResponse.json({ error: "unreadable", message: "paste a channel link or a @handle" }, { status: 400 });
    if (channels.length >= MAX_COMPETITORS) return NextResponse.json({ error: "too_many" }, { status: 400 });

    let id = parsed.id ?? "";
    if (!id && parsed.handle) {
      // The public channel page first (no quota), then the Data API when a key is there.
      // The title then comes from channels.list below, so the stored name is YouTube's own.
      id = (await handleChannelId(parsed.handle).catch(() => null)) ?? "";
    }
    if (!id) return NextResponse.json({ error: "not_found", message: "could not resolve that channel" }, { status: 404 });

    const own = await resolveChannelId().catch(() => null);
    if (own && own === id) return NextResponse.json({ error: "own_channel" }, { status: 400 });
    if (channels.some((c) => c.id === id)) return NextResponse.json({ error: "already" }, { status: 400 });

    // The id has to be a real channel, not a link with a wrong id cut down to 24 characters.
    const stats = ytConfigured() ? await getChannels([id], 3600).catch(() => []) : [];
    if (ytConfigured() && stats.length === 0) {
      return NextResponse.json({ error: "not_found", message: "no channel with that id" }, { status: 404 });
    }
    channels = [
      ...channels,
      {
        id,
        title: stats[0]?.title ?? parsed.handle ?? id,
        handle: parsed.handle ?? stats[0]?.handle,
        addedAt: new Date().toISOString(),
      },
    ];
  } else if (action === "remove") {
    const id = String(body.id ?? "");
    channels = channels.filter((c) => c.id !== id);
  } else {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  const store = await writeDoc<TrackedDoc>(TRACKED_KEY, { channels, updatedAt: new Date().toISOString() });
  const rows = await buildCompetitorRows(channels);
  return NextResponse.json(
    { channels, rows, store, mocked: ytMocked() },
    { headers: { "cache-control": "no-store" } },
  );
}
