import { NextResponse } from "next/server";
import { getFirst30State } from "@/lib/analytics-extra";
import { toVideoStatsDays } from "@/lib/video-table";

/** Owner-only: how much of each video's audience is still there at 30 seconds, worst first. */
export async function GET(req: Request) {
  const days = toVideoStatsDays(new URL(req.url).searchParams.get("days"));
  const state = await getFirst30State(days);
  if (state.kind === "setup") {
    return NextResponse.json({ ok: false, error: "setup", hasClient: state.hasClient, hasOwner: state.hasOwner }, { status: 400 });
  }
  if (state.kind === "signin") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (state.kind === "error") {
    return NextResponse.json({ ok: false, error: state.code, detail: state.message }, { status: 502 });
  }
  return NextResponse.json({ ok: true, days, data: state.data });
}
