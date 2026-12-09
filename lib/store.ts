/**
 * A small JSON document store for the things he types into the dashboard: the pipeline
 * cards and the A/B log.
 *
 * Three layers, in this order:
 *   1. Vercel KV / Upstash when it is configured — shared, survives deploys and restarts;
 *   2. a JSON file under data/store — works on any host with a writable disk;
 *   3. this server instance's memory — last resort, lost when the instance restarts.
 *
 * The page always says which layer answered, so nothing he types disappears quietly.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { kvCommand, kvConfig } from "@/lib/keyword-cache";

export type StoreKind = "kv" | "file" | "memory";

const memory = new Map<string, unknown>();
/** null = not tried yet, false = the disk refused a write, so stop trying it. */
let fileWritable: boolean | null = null;

const dir = () => path.join(process.cwd(), "data", "store");
const fileFor = (key: string) => path.join(dir(), `${key}.json`);
const kvKey = (key: string) => `doc:${key}`;

export async function readDoc<T>(key: string): Promise<{ value: T | null; store: StoreKind }> {
  if (kvConfig()) {
    const raw = await kvCommand<string>(["GET", kvKey(key)]);
    if (typeof raw === "string" && raw) {
      try {
        const value = JSON.parse(raw) as T;
        memory.set(key, value);
        return { value, store: "kv" };
      } catch {
        /* fall through to the local copies */
      }
    }
  }

  if (fileWritable !== false) {
    try {
      const raw = await fs.readFile(fileFor(key), "utf8");
      const value = JSON.parse(raw) as T;
      memory.set(key, value);
      fileWritable = true;
      return { value, store: "file" };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") fileWritable = false;
    }
  }

  const local = memory.get(key);
  // Nothing stored yet: report where the first write would land, not "memory", so a
  // fresh install does not warn about losing cards it never had.
  if (local === undefined) return { value: null, store: storeKind() };
  return { value: local as T, store: "memory" };
}

export async function writeDoc<T>(key: string, value: T): Promise<StoreKind> {
  memory.set(key, value);

  if (kvConfig()) {
    const ok = await kvCommand<string>(["SET", kvKey(key), JSON.stringify(value)]);
    if (ok === "OK") return "kv";
  }

  if (fileWritable !== false) {
    try {
      await fs.mkdir(dir(), { recursive: true });
      await fs.writeFile(fileFor(key), JSON.stringify(value), "utf8");
      fileWritable = true;
      return "file";
    } catch {
      fileWritable = false;
    }
  }

  return "memory";
}

/** Where a write would land right now, without writing anything. */
export function storeKind(): StoreKind {
  if (kvConfig()) return "kv";
  return fileWritable === false ? "memory" : "file";
}
