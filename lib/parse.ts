/**
 * Sheet parsing for the MicroFilm dashboard.
 * Self-contained on purpose: no imports, so the same code can run under
 * `node --experimental-strip-types` when regenerating the offline snapshot.
 *
 * The sheet is human-maintained, so every parser here is tolerant: it locates
 * tables by their header labels, skips decorative rows and never throws.
 */

export type Source = "live" | "snapshot" | "mixed" | "analytics";

export type TabRows = {
  summary: string[][];
  topics: string[][];
  videos: string[][];
  competitors: string[][];
  log: string[][];
};

export interface ChannelMetrics {
  subscribers: number | null;
  views28: number | null;
  hours28: number | null;
  /** Long-form-only watch hours, last 28 days (Shorts feed excluded). */
  hoursLong28?: number | null;
  views48: number | null;
  shortsViews: number | null;
  longViews: number | null;
  longCtr: number | null;
  updatedAt: string | null;
}

export type ThresholdKey =
  | "subs_full"
  | "hours_12m"
  | "pace_28"
  | "early_access"
  | "projection"
  | "other";

export interface ThresholdRow {
  key: ThresholdKey;
  labelAr: string;
  labelEn: string;
  current: number | null;
  required: number | null;
  ratio: number | null;
}

export type DemandLevel =
  | "very_high"
  | "high"
  | "medium"
  | "steady"
  | "low"
  | "unknown";

export interface TopicRow {
  title: string;
  demandRaw: string;
  demandLevel: DemandLevel;
  reason: string;
  formatRaw: string;
}

export interface VideoRow {
  title: string;
  kind: "short" | "long" | "other";
  views: number | null;
  note: string;
}

export interface CompetitorRow {
  name: string;
  subscribers: number | null;
  ratio: number | null;
  note: string;
  self: boolean;
}

export interface LogRow {
  date: string;
  dateISO: string | null;
  views28: number | null;
  hours28: number | null;
  hoursLong28: number | null;
  subscribers: number | null;
  views48: number | null;
  shortsViews: number | null;
  longViews: number | null;
  longCtr: number | null;
}

export interface DashboardData {
  metrics: ChannelMetrics;
  thresholds: ThresholdRow[];
  topics: TopicRow[];
  videos: VideoRow[];
  competitors: CompetitorRow[];
  log: LogRow[];
  notes: string[];
  meta: {
    source: Source;
    fetchedAt: string;
    sheetId: string;
    tabs: { summary: boolean; topics: boolean; videos: boolean; competitors: boolean; log: boolean };
  };
}

/* ------------------------------------------------------------------ utils */

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function toLatinDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = AR_DIGITS.indexOf(d);
    return String(i >= 0 ? i : FA_DIGITS.indexOf(d));
  });
}

/** Normalise Arabic text for tolerant label matching. */
export function norm(value: unknown): string {
  return toLatinDigits(String(value ?? ""))
    .replace(/[\u064B-\u0652\u0670\u0640\u200f\u200e]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Parse a number out of a cell: "8,817" -> 8817, "6.8%" -> 0.068, "—" -> null. */
export function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined) return null;
  let raw = toLatinDigits(String(value)).trim();
  if (!raw || /^[-—–.]+$/.test(raw)) return null;
  const isPercent = raw.includes("%");
  raw = raw.replace(/[%\s\u00a0,٬]/g, "").replace(/[^\d.\-+]/g, "");
  if (!raw || raw === "-" || raw === ".") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return isPercent ? parsed / 100 : parsed;
}

function cell(row: string[] | undefined, index: number): string {
  return String(row?.[index] ?? "").trim();
}

function nonEmptyCount(row: string[]): number {
  return row.filter((c) => String(c ?? "").trim() !== "").length;
}

function isNoteRow(row: string[]): boolean {
  return nonEmptyCount(row) === 1 && cell(row, 0).length > 70;
}

function headerIndex(rows: string[][], needles: string[]): number {
  const wanted = needles.map(norm);
  return rows.findIndex((row) => {
    const joined = norm(row.join(" | "));
    return wanted.every((needle) => joined.includes(needle));
  });
}

function tableSlice(rows: string[][], start: number): string[][] {
  const out: string[][] = [];
  for (let i = start; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.every((c) => String(c ?? "").trim() === "")) break;
    if (isNoteRow(row)) break;
    if (nonEmptyCount(row) === 1 && /[\u{1F300}-\u{1FAFF}]/u.test(cell(row, 0))) break;
    out.push(row);
  }
  return out;
}

/* ------------------------------------------------------------- csv parser */

/** RFC4180-ish CSV -> rows. Handles quotes, escaped quotes and newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/* ----------------------------------------------------------- tab parsers */

const THRESHOLD_KEYS: Array<{ key: ThresholdKey; test: string[]; en: string }> = [
  { key: "subs_full", test: ["المشتركين", "الكامل"], en: "Subscribers (full tier)" },
  { key: "hours_12m", test: ["ساعات", "12"], en: "Watch hours, last 12 months" },
  { key: "early_access", test: ["الوصول المبكر"], en: "Early access (500 subs + 3,000 hours)" },
  { key: "projection", test: ["لو فضلت الوتيره"], en: "12-month projection at this pace" },
  { key: "pace_28", test: ["وتيره اخر 28"], en: "28-day pace (hours)" },
];

function thresholdKey(label: string): { key: ThresholdKey; en: string } {
  const n = norm(label);
  const hit = THRESHOLD_KEYS.find((entry) => entry.test.every((t) => n.includes(norm(t))));
  if (hit) return { key: hit.key, en: hit.en };
  return { key: "other", en: label };
}

/**
 * A Sheet date cell exported as CSV can arrive as a raw Excel serial ("46355.38"), which
 * used to be printed as-is under "آخر تحديث". Serial 1 is 1900-01-01, and Excel's own
 * 1900 leap-year bug puts day 0 at 1899-12-30, so that is the epoch used here.
 */
export function excelSerial(value: string | null | undefined): string | null {
  const raw = toLatinDigits(String(value ?? "")).trim();
  if (!/^\d{5}(\.\d+)?$/.test(raw)) return null;
  const serial = Number(raw);
  if (!Number.isFinite(serial) || serial < 1 || serial > 60000) return null;
  const ms = Math.round((serial - 25569) * 86400_000);
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  const iso = date.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function parseSummary(rows: string[][]): {
  metrics: ChannelMetrics;
  thresholds: ThresholdRow[];
  notes: string[];
  updatedAt: string | null;
} {
  const metrics: ChannelMetrics = {
    subscribers: null,
    views28: null,
    hours28: null,
    views48: null,
    shortsViews: null,
    longViews: null,
    longCtr: null,
    updatedAt: null,
  };
  const notes: string[] = [];
  let updatedAt: string | null = null;

  for (const row of rows) {
    const label = norm(row.join(" "));
    const first = cell(row, 0);
    if (!updatedAt && label.includes(norm("آخر تحديث"))) {
      // The date can sit in the same cell as the label, or in the cell beside it, and it
      // can arrive as text or as a raw Excel serial number.
      for (const value of [first, cell(row, 1), row.slice(1).join(" ")]) {
        const text = toLatinDigits(String(value ?? "")).trim();
        if (!text) continue;
        const match = text.match(/\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2})?/);
        if (match) {
          updatedAt = match[0].replace("T", " ");
          break;
        }
        const serial = excelSerial(text) ?? excelSerial(text.split(":").slice(1).join(":"));
        if (serial) {
          updatedAt = serial;
          break;
        }
        const after = text.split(":").slice(1).join(":").trim();
        if (after) {
          updatedAt = after;
          break;
        }
      }
    }
    if (isNoteRow(row)) {
      notes.push(first);
      continue;
    }
    const key = norm(first);
    if (row.length >= 2) {
      if (key === norm("المشاهدات")) metrics.views28 = num(row[1]);
      else if (key === norm("ساعات المشاهدة")) metrics.hours28 = num(row[1]);
      else if (key === norm("المشتركين الكلي")) metrics.subscribers = num(row[1]);
      else if (key.startsWith(norm("مشاهدات آخر 48"))) metrics.views48 = num(row[1]);
    }
  }
  metrics.updatedAt = updatedAt;

  const thresholds: ThresholdRow[] = [];
  const idx = headerIndex(rows, ["البند", "الحالي", "المطلوب"]);
  if (idx >= 0) {
    for (const row of tableSlice(rows, idx + 1)) {
      const labelAr = cell(row, 0);
      if (!labelAr) continue;
      const current = num(row[1]);
      const required = num(row[2]);
      const ratio = current !== null && required ? current / required : null;
      const { key, en } = thresholdKey(labelAr);
      thresholds.push({ key, labelAr, labelEn: en, current, required, ratio });
    }
  }

  const paceRow = thresholds.find((r) => r.key === "pace_28");
  if (paceRow && paceRow.current !== null) metrics.hoursLong28 = paceRow.current;

  return { metrics, thresholds, notes, updatedAt };
}

const DEMAND_ORDER: Array<{ level: DemandLevel; test: string[] }> = [
  { level: "very_high", test: ["جدا"] },
  { level: "high", test: ["عالي"] },
  { level: "medium", test: ["متوسط"] },
  { level: "steady", test: ["ثابت"] },
  { level: "low", test: ["منخفض"] },
];

export function demandLevel(raw: string): DemandLevel {
  const n = norm(raw);
  const hit = DEMAND_ORDER.find((entry) => entry.test.every((t) => n.includes(t)));
  return hit ? hit.level : "unknown";
}

export function parseTopics(rows: string[][]): { topics: TopicRow[]; notes: string[] } {
  const notes: string[] = [];
  const topics: TopicRow[] = [];
  const idx = headerIndex(rows, ["الفيلم", "الطلب"]);
  if (idx >= 0) {
    for (const row of tableSlice(rows, idx + 1)) {
      const title = cell(row, 0);
      if (!title) continue;
      topics.push({
        title,
        demandRaw: cell(row, 1),
        demandLevel: demandLevel(cell(row, 1)),
        reason: cell(row, 2),
        formatRaw: cell(row, 3),
      });
    }
  }
  for (const row of rows) if (isNoteRow(row)) notes.push(cell(row, 0));
  return { topics, notes };
}

export function parseVideos(rows: string[][]): { videos: VideoRow[]; notes: string[] } {
  const notes: string[] = [];
  const videos: VideoRow[] = [];
  const idx = headerIndex(rows, ["الفيديو", "المشاهدات"]);
  if (idx >= 0) {
    for (const row of tableSlice(rows, idx + 1)) {
      const title = cell(row, 0);
      if (!title) continue;
      const kindRaw = norm(cell(row, 1));
      const kind: VideoRow["kind"] = kindRaw.includes(norm("شورت"))
        ? "short"
        : kindRaw.includes(norm("طويل"))
          ? "long"
          : "other";
      videos.push({ title, kind, views: num(row[2]), note: cell(row, 3) });
    }
  }
  for (const row of rows) if (isNoteRow(row)) notes.push(cell(row, 0));
  return { videos, notes };
}

export function parseCompetitors(rows: string[][]): { competitors: CompetitorRow[]; notes: string[] } {
  const notes: string[] = [];
  const competitors: CompetitorRow[] = [];
  const idx = headerIndex(rows, ["القناة", "المشتركين"]);
  if (idx >= 0) {
    for (const row of tableSlice(rows, idx + 1)) {
      const name = cell(row, 0);
      if (!name) continue;
      const n = norm(name);
      const self = n.includes(norm("قناتك")) || n.includes(norm("ميكروفيلم"));
      competitors.push({
        name,
        subscribers: num(row[1]),
        ratio: num(row[2]),
        note: cell(row, 3),
        self,
      });
    }
  }
  for (const row of rows) if (isNoteRow(row)) notes.push(cell(row, 0));
  competitors.sort((a, b) => (b.subscribers ?? 0) - (a.subscribers ?? 0));
  return { competitors, notes };
}

const LOG_COLUMNS: Array<{ key: keyof Omit<LogRow, "date" | "dateISO">; test: string[] }> = [
  { key: "longCtr", test: ["نسبه"] },
  { key: "views28", test: ["مشاهدات 28"] },
  { key: "hoursLong28", test: ["ساعات", "طويل", "28"] },
  { key: "hours28", test: ["ساعات", "28"] },
  { key: "subscribers", test: ["مشتركين"] },
  { key: "views48", test: ["48"] },
  { key: "shortsViews", test: ["شورت"] },
  { key: "longViews", test: ["طويل"] },
];

function parseDate(raw: string): { label: string; iso: string | null } {
  const value = toLatinDigits(raw).trim();
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (iso) {
    const [, y, m, d, hh = "00", mm = "00"] = iso;
    return { label: `${y}-${m}-${d} ${hh}:${mm}`, iso: `${y}-${m}-${d}T${hh.padStart(2, "0")}:${mm}:00` };
  }
  const dmy = value.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (dmy) {
    const [, d, m, y, hh = "00", mm = "00"] = dmy;
    const pad = (v: string) => v.padStart(2, "0");
    return { label: `${y}-${pad(m)}-${pad(d)} ${pad(hh)}:${mm}`, iso: `${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${mm}:00` };
  }
  return { label: value, iso: null };
}

export function parseLog(rows: string[][]): { log: LogRow[]; notes: string[] } {
  const notes: string[] = [];
  const log: LogRow[] = [];
  const idx = headerIndex(rows, ["التاريخ"]);
  if (idx >= 0) {
    const header = rows[idx].map(norm);
    const map = new Map<number, keyof Omit<LogRow, "date" | "dateISO">>();
    header.forEach((h, i) => {
      if (!h || h.includes(norm("تاريخ"))) return;
      const hit = LOG_COLUMNS.find((column) => column.test.every((t) => h.includes(norm(t))));
      if (hit && !Array.from(map.values()).includes(hit.key)) map.set(i, hit.key);
    });
    for (let i = idx + 1; i < rows.length; i += 1) {
      const row = rows[i];
      const raw = cell(row, 0);
      if (!raw) break;
      if (!/^\d/.test(toLatinDigits(raw))) break;
      const parsedDate = parseDate(raw);
      if (!parsedDate.iso) break;
      const entry: LogRow = {
        date: parsedDate.label,
        dateISO: parsedDate.iso,
        views28: null,
        hours28: null,
        hoursLong28: null,
        subscribers: null,
        views48: null,
        shortsViews: null,
        longViews: null,
        longCtr: null,
      };
      map.forEach((key, colIndex) => {
        entry[key] = num(row[colIndex]);
      });
      log.push(entry);
    }
  }
  for (const row of rows) if (isNoteRow(row)) notes.push(cell(row, 0));
  log.sort((a, b) => (a.dateISO ?? "").localeCompare(b.dateISO ?? ""));
  return { log, notes };
}

/* --------------------------------------------------------------- combine */

export function emptyData(): DashboardData {
  return {
    metrics: {
      subscribers: null,
      views28: null,
      hours28: null,
      views48: null,
      shortsViews: null,
      longViews: null,
      longCtr: null,
      updatedAt: null,
    },
    thresholds: [],
    topics: [],
    videos: [],
    competitors: [],
    log: [],
    notes: [],
    meta: {
      source: "snapshot",
      fetchedAt: new Date().toISOString(),
      sheetId: "",
      tabs: { summary: false, topics: false, videos: false, competitors: false, log: false },
    },
  };
}

export function parseDashboard(tabs: Partial<TabRows>, sheetId = ""): DashboardData {
  const data = emptyData();
  data.meta.sheetId = sheetId;
  const notes: string[] = [];

  if (tabs.summary?.length) {
    const parsed = parseSummary(tabs.summary);
    data.metrics = parsed.metrics;
    data.thresholds = parsed.thresholds;
    notes.push(...parsed.notes);
    data.meta.tabs.summary = true;
  }
  if (tabs.topics?.length) {
    const parsed = parseTopics(tabs.topics);
    data.topics = parsed.topics;
    notes.push(...parsed.notes);
    data.meta.tabs.topics = true;
  }
  if (tabs.videos?.length) {
    const parsed = parseVideos(tabs.videos);
    data.videos = parsed.videos;
    notes.push(...parsed.notes);
    data.meta.tabs.videos = true;
  }
  if (tabs.competitors?.length) {
    const parsed = parseCompetitors(tabs.competitors);
    data.competitors = parsed.competitors;
    notes.push(...parsed.notes);
    data.meta.tabs.competitors = true;
  }
  if (tabs.log?.length) {
    const parsed = parseLog(tabs.log);
    data.log = parsed.log;
    notes.push(...parsed.notes);
    data.meta.tabs.log = true;
  }

  const seen = new Set<string>();
  data.notes = notes.filter((note) => {
    const key = norm(note).slice(0, 80);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Fill headline metrics from the newest log row when the summary tab is thin.
  const latest = data.log[data.log.length - 1];
  if (latest) {
    if (data.metrics.subscribers === null) data.metrics.subscribers = latest.subscribers;
    if (data.metrics.views28 === null) data.metrics.views28 = latest.views28;
    if (data.metrics.hours28 === null) data.metrics.hours28 = latest.hours28;
    if (data.metrics.views48 === null) data.metrics.views48 = latest.views48;
    if (data.metrics.shortsViews === null) data.metrics.shortsViews = latest.shortsViews;
    if (data.metrics.longViews === null) data.metrics.longViews = latest.longViews;
    if (data.metrics.longCtr === null) data.metrics.longCtr = latest.longCtr;
    if (!data.metrics.updatedAt) data.metrics.updatedAt = latest.date;
  }

  return data;
}
