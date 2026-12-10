import { NextResponse } from "next/server";
import { getSession, refreshAccessToken, refreshTokenFor, studioMock } from "@/lib/google-auth";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * Live reachability check for one integration, run on the server.
 *
 * The response carries a code, an HTTP status and Google's own error message. It never
 * carries a key, a token or a secret, so it is safe to show in the browser.
 */

const env = (name: string) => (process.env[name] || "").trim();

interface TestResult {
  ok: boolean;
  code: string;
  status?: number;
  detail?: string;
  channel?: { title: string; subscribers: number | null };
}

function googleFailure(status: number, body: unknown): TestResult {
  const e = (body as { error?: { message?: string; status?: string; errors?: { reason?: string }[] } })?.error;
  const reason = e?.errors?.[0]?.reason || e?.status || "";
  const code =
    status === 401
      ? "unauthorized"
      : /accessNotConfigured|SERVICE_DISABLED/i.test(reason)
        ? "api_not_enabled"
        : status === 403
          ? "permission_denied"
          : status === 404
            ? "not_found"
            : `http_${status}`;
  return { ok: false, code, status, detail: e?.message };
}

async function getJson(url: string, init?: RequestInit): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function testYouTube(): Promise<TestResult> {
  const key = env("YOUTUBE_API_KEY");
  if (studioMock()) return { ok: true, code: "mock" };
  if (!key) return { ok: false, code: "no_key" };

  // Cheapest possible call (1 quota unit) that only proves the key works.
  const probe = await getJson("https://www.googleapis.com/youtube/v3/i18nLanguages?part=snippet&key=" + encodeURIComponent(key));
  if (probe.status !== 200) return googleFailure(probe.status, probe.body);

  const channelId = env("YOUTUBE_CHANNEL_ID");
  const handle = env("YOUTUBE_CHANNEL_HANDLE");
  if (!channelId && !handle) return { ok: true, code: "ok" };

  const qs = new URLSearchParams({ part: "snippet,statistics", key });
  if (channelId) qs.set("id", channelId);
  else qs.set("forHandle", handle);
  const ch = await getJson("https://www.googleapis.com/youtube/v3/channels?" + qs.toString());
  if (ch.status !== 200) return googleFailure(ch.status, ch.body);
  type Chan = { items?: { snippet?: { title?: string }; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] };
  const item = (ch.body as Chan)?.items?.[0];
  if (!item) return { ok: false, code: "channel_not_found" };
  return {
    ok: true,
    code: "ok",
    channel: {
      title: item.snippet?.title ?? "",
      subscribers: item.statistics?.hiddenSubscriberCount ? null : Number(item.statistics?.subscriberCount ?? 0),
    },
  };
}

async function testGoogleApi(target: "analytics" | "reporting" | "reach"): Promise<TestResult> {
  if (studioMock()) return { ok: true, code: "mock" };
  const session = await getSession().catch(() => null);
  const rt = session && refreshTokenFor(session);
  if (!session) return { ok: false, code: "no_session" };
  if (!rt) return { ok: false, code: "no_refresh" };

  let token: string;
  try {
    token = await refreshAccessToken(rt);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, code: msg === "invalid_grant" ? "invalid_grant" : "token_error", detail: msg };
  }

  if (target === "analytics") {
    // One day, one metric: the smallest real Analytics query.
    const day = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const qs = new URLSearchParams({ ids: "channel==MINE", startDate: day, endDate: day, metrics: "views" });
    const r = await getJson("https://youtubeanalytics.googleapis.com/v2/reports?" + qs.toString(), {
      headers: { authorization: "Bearer " + token },
    });
    if (r.status !== 200) return googleFailure(r.status, r.body);
    return { ok: true, code: "ok", status: r.status };
  }

  const r = await getJson("https://youtubereporting.googleapis.com/v1/jobs", {
    headers: { authorization: "Bearer " + token },
  });
  if (r.status !== 200) return googleFailure(r.status, r.body);
  const jobs = (r.body as { jobs?: { reportTypeId?: string }[] })?.jobs ?? [];
  if (target === "reach") {
    const reach = jobs.filter((j) => j.reportTypeId === "channel_reach_basic_a1");
    return { ok: true, code: "ok", status: r.status, detail: String(reach.length) };
  }
  return { ok: true, code: "ok", status: r.status, detail: String(jobs.length) };
}

export async function POST(req: Request) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const body = (await req.json().catch(() => ({}))) as { target?: string };
  const target = body.target;
  try {
    if (target === "youtube") return NextResponse.json(await testYouTube());
    if (target === "analytics" || target === "reporting" || target === "reach")
      return NextResponse.json(await testGoogleApi(target));
    return NextResponse.json({ ok: false, code: "unknown_target" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, code: "network", detail: e instanceof Error ? e.message : String(e) });
  }
}
