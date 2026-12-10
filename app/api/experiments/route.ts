import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readDoc, writeDoc } from "@/lib/store";
import { buildPatterns, newExperiment, type Experiment, type ExperimentsDoc } from "@/lib/experiments";
import { currentSession, unauthorized } from "@/lib/access";

/**
 * The A/B log. GET returns the tests plus the patterns computed from them, POST takes
 * create / delete and answers with the whole list so the page never guesses.
 */
export const dynamic = "force-dynamic";

const KEY = "experiments";
const empty = (): ExperimentsDoc => ({ tests: [], updatedAt: new Date().toISOString() });

async function load(): Promise<{ doc: ExperimentsDoc; store: "kv" | "file" | "memory" }> {
  const { value, store } = await readDoc<ExperimentsDoc>(KEY);
  return { doc: value ?? empty(), store };
}

export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const { doc, store } = await load();
  return NextResponse.json(
    { tests: doc.tests, patterns: buildPatterns(doc.tests), store },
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
  const { doc } = await load();
  const now = new Date().toISOString();
  let tests: Experiment[] = [...doc.tests];

  if (action === "create") {
    const test = newExperiment(body.test, randomUUID());
    if (!test) return NextResponse.json({ error: "invalid_test" }, { status: 400 });
    tests = [test, ...tests];
  } else if (action === "delete") {
    const id = String(body.id ?? "");
    tests = tests.filter((test) => test.id !== id);
  } else {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  const store = await writeDoc<ExperimentsDoc>(KEY, { tests, updatedAt: now });
  return NextResponse.json(
    { tests, patterns: buildPatterns(tests), store },
    { headers: { "cache-control": "no-store" } },
  );
}
