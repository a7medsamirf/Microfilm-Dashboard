import { parseCsv, parseDashboard, type DashboardData, type TabRows } from "./parse";
import { REVALIDATE_SECONDS, SHEET_ID, SHEET_PUB_ID, TABS, type TabConfig } from "./config";
import snapshotJson from "@/data/snapshot.json";

const snapshot = snapshotJson as unknown as DashboardData;

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/**
 * Reads one tab as CSV. Tries, in order:
 *   1. the published-to-web CSV (official, no API key, no quota)
 *   2. the gviz CSV (works as soon as the sheet is shared "anyone with the link")
 * Returns null when neither answers, so the caller can fall back to the snapshot.
 */
async function fetchTab(tab: TabConfig): Promise<string[][] | null> {
  const urls: string[] = [];
  if (SHEET_PUB_ID) {
    urls.push(
      `https://docs.google.com/spreadsheets/d/e/${SHEET_PUB_ID}/pub?gid=${tab.gid}&single=true&output=csv`,
    );
  }
  urls.push(
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${tab.gid}&headers=0`,
  );

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/csv,text/plain,*/*" },
        next: { revalidate: REVALIDATE_SECONDS, tags: ["sheet"] },
      });
      if (!res.ok) continue;
      const text = await res.text();
      const head = text.slice(0, 300).toLowerCase();
      if (!text.trim() || head.includes("<!doctype") || head.includes("<html")) continue;
      const rows = parseCsv(text);
      if (rows.length > 1) return rows;
    } catch {
      // network hiccup: try the next source, then the snapshot
    }
  }
  return null;
}

function withSnapshot(data: DashboardData, missing: Set<string>): DashboardData {
  if (missing.has("summary")) {
    data.metrics = { ...snapshot.metrics, ...pickFilled(data.metrics) };
    data.thresholds = snapshot.thresholds;
    data.notes = [...new Set([...data.notes, ...snapshot.notes])];
  }
  if (missing.has("topics") && data.topics.length === 0) data.topics = snapshot.topics;
  if (missing.has("videos") && data.videos.length === 0) data.videos = snapshot.videos;
  if (missing.has("competitors") && data.competitors.length === 0) data.competitors = snapshot.competitors;
  if (missing.has("log") && data.log.length === 0) data.log = snapshot.log;
  return data;
}

function pickFilled<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== undefined),
  ) as Partial<T>;
}

export async function getDashboardData(): Promise<DashboardData> {
  const results = await Promise.all(
    TABS.map(async (tab) => ({ key: tab.key as keyof TabRows, rows: await fetchTab(tab) })),
  );

  const tabs: Partial<TabRows> = {};
  const missing = new Set<string>();
  let live = 0;
  for (const { key, rows } of results) {
    if (rows) {
      tabs[key] = rows;
      live += 1;
    } else {
      missing.add(key);
    }
  }

  const fetchedAt = new Date().toISOString();

  if (live === 0) {
    return { ...snapshot, meta: { ...snapshot.meta, source: "snapshot", fetchedAt } };
  }

  const data = parseDashboard(tabs, SHEET_ID);
  withSnapshot(data, missing);
  data.meta.source = missing.size === 0 ? "live" : "mixed";
  data.meta.fetchedAt = fetchedAt;
  data.meta.tabs = {
    summary: !missing.has("summary"),
    topics: !missing.has("topics"),
    videos: !missing.has("videos"),
    competitors: !missing.has("competitors"),
    log: !missing.has("log"),
  };
  return data;
}
