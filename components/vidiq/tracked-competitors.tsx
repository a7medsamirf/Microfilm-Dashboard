"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Eye, Plus, Radar, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { VideoThumb } from "@/components/vidiq/score";
import { GradeChip, GradeBar } from "@/components/vidiq/grade";
import { fmtCompact, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CompetitorRow, TrackedChannel } from "@/lib/competitors";
import type { StoreKind } from "@/lib/store";

const compTexts = {
  ar: {
    title: "قنوات بتتابعها",
    subtitle: "ضيف أي قناة ملخصات عربية بلينك أو @هاندل، وشوف بتنزل إيه وبتعمل كام",
    add: "ضيف قناة",
    placeholder: "لينك القناة أو @handle",
    adding: "بيدور…",
    empty: "مفيش قنوات مضافة. ضيف أول قناة من الخانة فوق.",
    unreadable: "مش قادر أقرا اللينك ده. الصق لينك القناة أو الـ @هاندل.",
    notFound: "مش لاقي القناة دي. اتأكد من اللينك أو الهاندل.",
    ownChannel: "دي قناتك إنت، مش محتاجة تتابعها من هنا.",
    already: "القناة دي مضافة بالفعل.",
    tooMany: "الحد ٨ قنوات.",
    remove: "شيل القناة",
    subs: "مشترك",
    median: "وسيط مشاهدات/يوم",
    latest: "آخر فيديوهات",
    noVideos: "مفيش فيديوهات راجعة من يوتيوب.",
    views: "مشاهدة",
    vpd: "مشاهدة/يوم",
    open: "افتح على يوتيوب",
    mock: "بيانات تجريبية",
    storeKv: "القنوات محفوظة في المخزن المشترك (KV).",
    storeFile: "القنوات محفوظة في ملف على السيرفر (data/store).",
    storeMemory: "القنوات في ذاكرة السيرفر بس — ممكن تضيع لو السيرفر عمل restart.",
    hint: "الأرقام بتتقرا من يوتيوب كل مرة، فالفيديو الجديد عندهم بيظهر لوحده.",
  },
  en: {
    title: "Channels you track",
    subtitle: "Add any Arabic recap channel by link or @handle, and see what they publish and how it performs",
    add: "Add channel",
    placeholder: "Channel link or @handle",
    adding: "Looking…",
    empty: "No channels added yet. Add the first one above.",
    unreadable: "Cannot read that. Paste the channel link or the @handle.",
    notFound: "Could not find that channel. Check the link or handle.",
    ownChannel: "That is your own channel, no need to track it here.",
    already: "That channel is already on the list.",
    tooMany: "The limit is 8 channels.",
    remove: "Remove channel",
    subs: "subs",
    median: "median views/day",
    latest: "Latest uploads",
    noVideos: "YouTube returned no videos.",
    views: "views",
    vpd: "views/day",
    open: "Open on YouTube",
    mock: "Sample data",
    storeKv: "Channels are in the shared KV store.",
    storeFile: "Channels are in a file on the server (data/store).",
    storeMemory: "Channels are only in this server's memory — a restart can lose them.",
    hint: "The numbers are read from YouTube on every visit, so a new upload on their side shows up on its own.",
  },
} as const;

const inputClass =
  "bg-background border-border/80 focus:border-brand w-full rounded-xl border px-3 py-2 text-sm outline-none";

export function TrackedCompetitors() {
  const { lang } = usePrefs();
  const text = compTexts[lang];

  const [rows, setRows] = useState<CompetitorRow[]>([]);
  const [store, setStore] = useState<StoreKind | null>(null);
  const [mocked, setMocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState<keyof typeof text | null>(null);

  const apply = useCallback(
    (json: { rows: CompetitorRow[]; store: StoreKind; mocked: boolean }) => {
      setRows(json.rows);
      setStore(json.store);
      setMocked(json.mocked);
    },
    [],
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/competitors", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      apply((await res.json()) as { rows: CompetitorRow[]; store: StoreKind; mocked: boolean });
    } catch {
      /* the section stays empty rather than inventing channels */
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/competitors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "add", input }),
      });
      if (res.ok) {
        apply((await res.json()) as { rows: CompetitorRow[]; store: StoreKind; mocked: boolean });
        setInput("");
      } else {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          json.error === "own_channel"
            ? "ownChannel"
            : json.error === "already"
              ? "already"
              : json.error === "too_many"
                ? "tooMany"
                : json.error === "not_found"
                  ? "notFound"
                  : "unreadable",
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/competitors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "remove", id }),
      });
      if (res.ok) apply((await res.json()) as { rows: CompetitorRow[]; store: StoreKind; mocked: boolean });
    } finally {
      setBusy(false);
    }
  };

  const storeNote = store === "kv" ? text.storeKv : store === "file" ? text.storeFile : store === "memory" ? text.storeMemory : "";
  const max = Math.max(1, ...rows.map((row) => row.medianViewsPerDay ?? 0));

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-extrabold">
              <Radar className="size-4" />
              {text.title}
            </h2>
            <p className="text-muted-foreground text-[11px]">{text.subtitle}</p>
          </div>
          {mocked ? <span className="bg-warning/12 text-warning rounded-full px-2 py-0.5 text-[10px] font-bold">{text.mock}</span> : null}
        </div>

        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={text.placeholder}
            className={cn(inputClass, "min-w-[220px] flex-1")}
            dir="auto"
          />
          <Button type="submit" disabled={busy || !input.trim()}>
            <Plus className="size-3.5" />
            {busy ? text.adding : text.add}
          </Button>
        </form>
        {error ? <p className="text-danger text-[11px] font-bold">{text[error]}</p> : null}
        {storeNote ? <p className="text-muted-foreground text-[11px]">{storeNote}</p> : null}

        {loading ? <p className="text-muted-foreground text-[11px]">…</p> : null}
        {!loading && rows.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-[11px]">{text.empty}</p>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((row) => (
            <div key={row.channel.id} className="rounded-xl border border-border/70 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <a
                    href={`https://www.youtube.com/channel/${row.channel.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-brand inline-flex items-center gap-1 text-xs font-extrabold"
                    dir="auto"
                  >
                    {row.channel.title}
                    <ExternalLink className="size-3" />
                  </a>
                  <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold">
                    <span className="inline-flex items-center gap-0.5">
                      <Users className="size-3" />
                      {row.subscribers === null ? "—" : fmtCompact(row.subscribers, lang)} {text.subs}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Eye className="size-3" />
                      {row.medianViewsPerDay === null ? "—" : fmtNumber(row.medianViewsPerDay, lang)} {text.median}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {row.medianViewsPerDay !== null ? (
                    <GradeChip value={Math.round((row.medianViewsPerDay / max) * 100)} suffix="%" />
                  ) : null}
                  <button
                    type="button"
                    aria-label={text.remove}
                    title={text.remove}
                    onClick={() => void remove(row.channel.id)}
                    className="text-muted-foreground hover:bg-danger/10 hover:text-danger rounded-md p-1"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-muted-foreground mt-2 text-[10px] font-bold">{text.latest}</p>
              {row.videos.length === 0 ? (
                <p className="text-muted-foreground text-[10px]">{text.noVideos}</p>
              ) : (
                <ul className="mt-1 space-y-1.5">
                  {row.videos.slice(0, 4).map((video) => (
                    <li key={video.id} className="flex items-center gap-2">
                      <a
                        href={`https://www.youtube.com/watch?v=${video.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-14 shrink-0"
                      >
                        <VideoThumb id={video.id} title={video.title} />
                      </a>
                      <div className="min-w-0 flex-1">
                        <a
                          href={`https://www.youtube.com/watch?v=${video.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-brand line-clamp-1 text-[10px] font-bold"
                          dir="auto"
                        >
                          {video.title}
                        </a>
                        <div className="flex items-center gap-2">
                          <GradeBar value={Math.min(100, (video.viewsPerDay / Math.max(1, max)) * 100)} className="h-1" />
                          <span className="text-muted-foreground shrink-0 text-[9px] font-semibold tabular-nums">
                            {fmtCompact(video.views, lang)} · {fmtNumber(video.viewsPerDay, lang)}/{lang === "ar" ? "يوم" : "d"}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <p className="text-muted-foreground text-[10px]">{text.hint}</p>
      </CardContent>
    </Card>
  );
}
