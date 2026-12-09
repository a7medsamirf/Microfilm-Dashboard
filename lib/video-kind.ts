/**
 * Short or long-form, answered by YouTube itself rather than guessed from the clock.
 *
 * YouTube serves /shorts/<id> only for a Short; for any other video it redirects to /watch.
 * That redirect is the answer, it costs no API quota, and it works for other channels' videos
 * where the Analytics content-type dimension cannot reach.
 */
const TTL_MS = 24 * 3600_000;
const CACHE = new Map<string, { kind: "short" | "long"; at: number }>();
const TIMEOUT_MS = 5000;
const CONCURRENCY = 6;

async function checkOne(id: string): Promise<"short" | "long" | null> {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${encodeURIComponent(id)}`, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (compatible; microfilm-dashboard)" },
    });
    if (res.status >= 300 && res.status < 400) return "long";
    if (res.status === 200) return "short";
    return null;
  } catch {
    return null;
  }
}

/** Classify a batch. Videos YouTube did not answer for are simply absent from the map. */
export async function classifyVideos(ids: string[]): Promise<Map<string, "short" | "long">> {
  const map = new Map<string, "short" | "long">();
  if (process.env.YOUTUBE_MOCK === "1") return map;

  const todo: string[] = [];
  for (const id of ids) {
    const hit = CACHE.get(id);
    if (hit && Date.now() - hit.at < TTL_MS) map.set(id, hit.kind);
    else if (!todo.includes(id)) todo.push(id);
  }

  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const id = todo[next++];
      // One retry: a single flaky response should not push the whole list onto the length rule.
      const kind = (await checkOne(id)) ?? (await checkOne(id));
      if (!kind) continue;
      CACHE.set(id, { kind, at: Date.now() });
      map.set(id, kind);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
  return map;
}
