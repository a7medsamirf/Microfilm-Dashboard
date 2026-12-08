import { NextResponse } from "next/server";
import { getSession, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { loadVideoStats, mockVideoStats, toVideoStatsDays, type VideoStatRow } from "@/lib/video-table";

/**
 * The download button on the outliers page: the same per-video table as a file.
 * CSV is written with a UTF-8 BOM so Excel opens the Arabic titles correctly.
 */
type ColKey = keyof VideoStatRow | "published_date";

const COLUMNS: { key: ColKey; label: string }[] = [
  { key: "id", label: "video_id" },
  { key: "title", label: "title" },
  { key: "published_date", label: "published_date" },
  { key: "durationSec", label: "duration_sec" },
  { key: "kind", label: "kind" },
  { key: "views", label: "views" },
  { key: "hours", label: "watch_hours" },
  { key: "avgViewSec", label: "avg_view_sec" },
  { key: "avgViewPct", label: "avg_view_percent" },
  { key: "impressions", label: "impressions" },
  { key: "ctr", label: "ctr_percent" },
  { key: "likes", label: "likes" },
  { key: "comments", label: "comments" },
  { key: "shares", label: "shares" },
  { key: "subsGained", label: "subscribers_gained" },
  { key: "subsLost", label: "subscribers_lost" },
  { key: "subsNet", label: "subscribers_net" },
];

function cell(row: VideoStatRow, key: ColKey): string {
  if (key === "published_date") return row.publishedAt ? row.publishedAt.slice(0, 10) : "";
  const value = row[key as keyof VideoStatRow];
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  return String(value);
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const days = toVideoStatsDays(url.searchParams.get("days"));
  const format = (url.searchParams.get("format") || "csv").toLowerCase();

  let data;
  if (studioMock()) {
    data = mockVideoStats(days);
  } else {
    const session = await getSession();
    const rt = session && refreshTokenFor(session);
    if (!session || !rt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    try {
      const token = await refreshAccessToken(rt);
      data = await loadVideoStats(token, days);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return NextResponse.json({ error: "api", detail: message }, { status: 502 });
    }
  }

  if (format === "json") return NextResponse.json(data, { headers: { "cache-control": "no-store" } });

  // ?kind=short|long exports just that list, the same split the table shows.
  const kind = (url.searchParams.get("kind") || "").toLowerCase();
  const rows = kind === "short" || kind === "long" ? data.rows.filter((r) => r.kind === kind) : data.rows;

  const lines = [COLUMNS.map((c) => c.label).join(",")];
  for (const row of rows) lines.push(COLUMNS.map((c) => csvField(cell(row, c.key))).join(","));
  const body = `\uFEFF${lines.join("\r\n")}\r\n`;
  const suffix = kind === "short" || kind === "long" ? `-${kind}` : "";
  const name = `microfilm-videos${suffix}-${data.period.days}d-${data.period.end}.csv`;

  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
