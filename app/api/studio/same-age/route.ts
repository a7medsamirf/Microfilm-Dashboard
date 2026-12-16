import { NextResponse } from "next/server";
import { getSameAgeState, SAME_AGE_LIMIT } from "@/lib/same-age-server";
import { currentSession, unauthorized } from "@/lib/access";

/** Owner-only: the last uploads side by side at the same age. */
export async function GET(req: Request) {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const params = new URL(req.url).searchParams;
  // `useStudioJson` sends the count as `days`; `limit` is the name this route documents.
  const raw = Number(params.get("limit") ?? params.get("days"));
  const limit = Number.isFinite(raw) && raw >= 1 && raw <= 10 ? Math.round(raw) : SAME_AGE_LIMIT;
  const state = await getSameAgeState(limit);
  if (state.kind === "setup") {
    return NextResponse.json(
      { ok: false, error: "setup", hasClient: state.hasClient, hasOwner: state.hasOwner },
      { status: 400 },
    );
  }
  if (state.kind === "signin") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (state.kind === "error") {
    return NextResponse.json({ ok: false, error: state.code, detail: state.message }, { status: 502 });
  }
  return NextResponse.json({ ok: true, limit, data: state.data });
}
