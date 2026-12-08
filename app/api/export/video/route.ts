import { NextResponse } from "next/server";
import { getSession, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { loadOneVideo, mockOneVideo, toVideoStatsDays } from "@/lib/video-table";

/**
 * One video's own report, from its detail page.
 *
 * One table, so Excel opens it as a single sheet: a row per day for the chosen period,
 * then a TOTAL row carrying the numbers that only exist for the whole period (likes,
 * comments, shares, impressions, CTR, average view duration and percentage).
 */
const HEAD = [
  "video_id",
  "title",
  "published_date",
  "duration_sec",
  "period_days",
  "period_start",
  "period_end",
  "date",
  "views",
  "watch_hours",
  "avg_view_sec",
  "avg_view_percent",
  "likes",
  "comments",
  "shares",
  "subscribers_gained",
  "subscribers_lost",
  "subscribers_net",
  "impressions",
  "ctr_percent",
];

const round = (v: number) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  const days = toVideoStatsDays(url.searchParams.get("days"));
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  if (!/^[A-Za-z0-9_-]{4,20}$/.test(id)) return NextResponse.json({ error: "bad_video" }, { status: 400 });

  let data;
  if (studioMock()) {
    data = mockOneVideo(days, id);
  } else {
    const session = await getSession();
    const rt = session && refreshTokenFor(session);
    if (!session || !rt) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    try {
      const token = await refreshAccessToken(rt);
      data = await loadOneVideo(token, days, id);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return NextResponse.json({ error: "api", detail: message }, { status: 502 });
    }
  }

  if (format === "json") return NextResponse.json(data, { headers: { "cache-control": "no-store" } });

  const row = data.row;
  const base = [
    csvField(row.id),
    csvField(row.title),
    row.publishedAt ? row.publishedAt.slice(0, 10) : "",
    String(row.durationSec),
    String(data.period.days),
    data.period.start,
    data.period.end,
  ];

  const lines = [HEAD.join(",")];
  for (const day of data.daily) {
    lines.push(
      [
        ...base,
        day.date,
        String(day.views),
        round(day.hours),
        "",
        "",
        "",
        "",
        "",
        String(day.gained),
        String(day.lost),
        String(day.gained - day.lost),
        "",
        "",
      ].join(","),
    );
  }

  const viewsTotal = data.daily.length ? data.daily.reduce((s, d) => s + d.views, 0) : row.views;
  const hoursTotal = data.daily.length ? data.daily.reduce((s, d) => s + d.hours, 0) : row.hours;
  const gainedTotal = data.daily.length ? data.daily.reduce((s, d) => s + d.gained, 0) : row.subsGained;
  const lostTotal = data.daily.length ? data.daily.reduce((s, d) => s + d.lost, 0) : row.subsLost;

  lines.push(
    [
      ...base,
      "TOTAL",
      String(viewsTotal),
      round(hoursTotal),
      round(row.avgViewSec),
      round(row.avgViewPct),
      String(row.likes),
      String(row.comments),
      String(row.shares),
      String(gainedTotal),
      String(lostTotal),
      String(gainedTotal - lostTotal),
      row.impressions === null ? "" : String(row.impressions),
      row.ctr === null ? "" : round(row.ctr),
    ].join(","),
  );

  const body = `\uFEFF${lines.join("\r\n")}\r\n`;
  const name = `microfilm-video-${id}-${data.period.days}d-${data.period.end}.csv`;

  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
