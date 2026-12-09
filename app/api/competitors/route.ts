import { NextRequest, NextResponse } from "next/server";
import { readDoc, writeDoc } from "@/lib/store";
import { MAX_COMPETITORS, parseChannelInput, type CompetitorRow, type TrackedChannel, type TrackedDoc } from "@/lib/competitors";
import { getChannelUploads, getChannels, resolveChannelId, ytConfigured, ytMocked } from "@/lib/youtube";
import { handleChannelId } from "@/lib/own-channel";

/**
 * The competitor channels he added himself. The list of ids is stored; the numbers are
 * read fresh (cached by lib/youtube) on every visit, because a competitor's stats are
 * exactly the thing that changes without him doing anything.
 */
export const dynamic = "force-dynamic";

const KEY = "competitors";
const empty = (): TrackedDoc => ({ channels: [], updatedAt: new Date().toISOString() });

const vpd = (views: number, publishedAt: string) => {
  const at = new Date(publishedAt).getTime();
  const days = Number.isFinite(at) ? Math.max((Date.now() - at) / 86400_000, 1 / 24) : 1;
  return Math.round(views / days);
};

const median = (values: number[]) => {
  const nums = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : Math.round((nums[mid - 1] + nums[mid]) / 2);
};

async function load(): Promise<{ doc: TrackedDoc; store: "kv" | "file" | "memory" }> {
  const { value, store } = await readDoc<TrackedDoc>(KEY);
  return { doc: value ?? empty(), store };
}

async function rowsFor(channels: TrackedChannel[]): Promise<CompetitorRow[]> {
  if (!ytConfigured() || channels.length === 0) {
    return channels.map((channel) => ({ channel, subscribers: null, medianViewsPerDay: null, videos: [] }));
  }
  const stats = await getChannels(channels.map((c) => c.id), 3600).catch(() => []);
  const subsById = new Map(stats.map((c) => [c.id, c.subscribers]));
  const rows: CompetitorRow[] = [];
  for (const channel of channels) {
    const uploads = await getChannelUploads(channel.id, 8).catch(() => []);
    const videos = uploads.map((v) => ({
      id: v.id,
      title: v.title,
      views: v.views,
      publishedAt: v.publishedAt,
      viewsPerDay: vpd(v.views, v.publishedAt),
      isShort: v.durationSec > 0 && v.durationSec <= 180,
    }));
    rows.push({
      channel: { ...channel, title: stats.find((c) => c.id === channel.id)?.title || channel.title },
      subscribers: subsById.get(channel.id) ?? null,
      medianViewsPerDay: median(videos.map((v) => v.viewsPerDay)),
      videos,
    });
  }
  return rows;
}

export async function GET() {
  const { doc, store } = await load();
  const rows = await rowsFor(doc.channels);
  return NextResponse.json({ channels: doc.channels, rows, store, mocked: ytMocked() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad_body" }, { status: 400 });
  const action = String(body.action ?? "");
  const { doc } = await load();
  let channels = [...doc.channels];

  if (action === "add") {
    const parsed = parseChannelInput(String(body.input ?? ""));
    if (!parsed) return NextResponse.json({ error: "unreadable", message: "paste a channel link or a @handle" }, { status: 400 });
    if (channels.length >= MAX_COMPETITORS) return NextResponse.json({ error: "too_many" }, { status: 400 });

    let id = parsed.id ?? "";
    if (!id && parsed.handle) {
      // The public channel page first (no quota), then the Data API when a key is there.
      // The public channel page, which costs no quota. The title then comes from
      // channels.list below, so the stored name is YouTube's own.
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

  const store = await writeDoc<TrackedDoc>(KEY, { channels, updatedAt: new Date().toISOString() });
  const rows = await rowsFor(channels);
  return NextResponse.json({ channels, rows, store, mocked: ytMocked() }, { headers: { "cache-control": "no-store" } });
}
