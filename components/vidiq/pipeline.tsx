"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  GripVertical,
  KanbanSquare,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { GradeChip } from "@/components/vidiq/grade";
import { CoverBadge } from "@/components/vidiq/own-badge";
import { useArchive } from "@/components/vidiq/use-archive";
import { cn } from "@/lib/utils";
import {
  STAGES,
  daysInStage,
  isStuck,
  nextStage,
  prevStage,
  type PipelineCard,
  type Stage,
} from "@/lib/pipeline";
import type { StoreKind } from "@/lib/store";

export const pipelineTexts = {
  ar: {
    title: "خط الإنتاج",
    subtitle: "كل فكرة فيلم كارت واحد، بيتحرك من عمود لللي بعده لحد ما يترفع",
    addTitle: "فكرة جديدة",
    addFilm: "اسم الفيلم",
    addFilmHint: "مثال: The Substance",
    addDemand: "الطلب (0-100)",
    addDemandHint: "من صفحة الكلمات",
    addNote: "ملاحظة (اختياري)",
    add: "أضف كارت",
    stageIdea: "فكرة",
    stageScript: "سكريبت",
    stageVoice: "صوت",
    stageEdit: "مونتاج",
    stageUploaded: "مرفوع",
    emptyColumn: "مفيش كروت هنا",
    demandLabel: "طلب",
    noDemand: "مفيش طلب مسجّل",
    stuck: "واقف من {n} يوم",
    today: "النهاردة",
    days: "من {n} يوم",
    moveNext: "انقل لللي بعده",
    movePrev: "رجّعه لللي قبله",
    remove: "امسح الكارت",
    stats: "إحصائيات الفيديو",
    pasteLink: "الصق لينك الفيديو",
    save: "حفظ",
    saving: "بيحفظ…",
    storeKv: "الكروت محفوظة في المخزن المشترك (KV)، فبتفضل بعد أي نشر.",
    storeFile: "الكروت محفوظة في ملف على السيرفر (data/store)، فبتفضل طول ما السيرفر شغال بنفس الملفات. على Vercel الملفات مش بتتحفظ، فلو المسار ده هو اللي شغال هيتحول لذاكرة.",
    storeMemory: "تحذير: الكروت في ذاكرة السيرفر بس، وممكن تضيع لو السيرفر عمل restart. فيه نسخة في المتصفح ده وبتترجع لوحدها لو السيرفر فضى، بس متعتمدش عليها لو بتفتح اللوحة من جهاز تاني.",
    loadError: "مش قادر يقرا الكروت دلوقتي. جرّب تحديث الصفحة.",
    totalOne: "كارت واحد في الخط",
    totalFew: "{n} كروت في الخط",
    totalMany: "{n} كارت في الخط",
    totalNone: "مفيش كروت في الخط",
    hint: "اسحب الكارت للعمود اللي بعده، أو استخدم السهمين. أول ما الفيديو يترفع حط اللينك في كارت «مرفوع» عشان يوصلك بإحصائياته.",
    ownNote: "عندك نسخة من الفيلم ده بالفعل — شوف الفيديو قبل ما تعمله تاني.",
  },
  en: {
    title: "Pipeline",
    subtitle: "One card per film, moving from column to column until it is uploaded",
    addTitle: "New idea",
    addFilm: "Film",
    addFilmHint: "e.g. The Substance",
    addDemand: "Demand (0-100)",
    addDemandHint: "from the keyword page",
    addNote: "Note (optional)",
    add: "Add card",
    stageIdea: "Idea",
    stageScript: "Script",
    stageVoice: "Voice",
    stageEdit: "Edit",
    stageUploaded: "Uploaded",
    emptyColumn: "No cards here",
    demandLabel: "demand",
    noDemand: "No demand score yet",
    stuck: "Stuck {n} days",
    today: "Today",
    days: "{n}d in stage",
    moveNext: "Move forward",
    movePrev: "Move back",
    remove: "Delete card",
    stats: "Video stats",
    pasteLink: "Paste the video link",
    save: "Save",
    saving: "Saving…",
    storeKv: "Cards are in the shared KV store, so they survive a redeploy.",
    storeFile: "Cards are in a file on the server (data/store), so they survive as long as that server keeps its disk. Vercel does not keep files, so on Vercel this turns into memory.",
    storeMemory: "Warning: cards are only in this server instance's memory and can be lost on a restart. This browser keeps a copy and puts it back if the server comes up empty, but do not rely on that from another device.",
    loadError: "Could not read the cards. Try refreshing the page.",
    totalOne: "1 card in the pipeline",
    totalFew: "{n} cards in the pipeline",
    totalMany: "{n} cards in the pipeline",
    totalNone: "No cards in the pipeline",
    hint: "Drag a card to the next column, or use the arrows. Once the video is up, paste its link into the card in Uploaded so it connects to its stats.",
    ownNote: "You already have this film — open your video before making it again.",
  },
} as const;

const MIRROR_KEY = "microfilm.pipeline.v1";

function readMirror(): PipelineCard[] {
  try {
    const raw = window.localStorage.getItem(MIRROR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PipelineCard[]) : [];
  } catch {
    return [];
  }
}

function writeMirror(cards: PipelineCard[]): void {
  try {
    window.localStorage.setItem(MIRROR_KEY, JSON.stringify(cards));
  } catch {
    /* a blocked localStorage is not worth breaking the board over */
  }
}

function fill(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

const STAGE_LABEL = {
  idea: "stageIdea",
  script: "stageScript",
  voice: "stageVoice",
  edit: "stageEdit",
  uploaded: "stageUploaded",
} as const;

export function PipelineBoard() {
  const { lang } = usePrefs();
  const text = pipelineTexts[lang];
  const { cover, unknown: archiveUnknown } = useArchive();

  const [cards, setCards] = useState<PipelineCard[]>([]);
  const [store, setStore] = useState<StoreKind | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [film, setFilm] = useState("");
  const [demand, setDemand] = useState("");
  const [note, setNote] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);

  const apply = useCallback((next: PipelineCard[], kind: StoreKind) => {
    setCards(next);
    setStore(kind);
    writeMirror(next);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/pipeline", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { cards: PipelineCard[]; store: StoreKind };
      if (json.cards.length === 0) {
        const mirror = readMirror();
        if (mirror.length > 0) {
          const back = await fetch("/api/pipeline", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "restore", cards: mirror }),
          });
          if (back.ok) {
            const restored = (await back.json()) as { cards: PipelineCard[]; store: StoreKind };
            if (restored.cards.length > 0) {
              apply(restored.cards, restored.store);
              setLoading(false);
              return;
            }
          }
        }
      }
      apply(json.cards, json.store);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      try {
        const res = await fetch("/api/pipeline", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) return false;
        const json = (await res.json()) as { cards: PipelineCard[]; store: StoreKind };
        apply(json.cards, json.store);
        return true;
      } catch {
        return false;
      } finally {
        setBusy(false);
      }
    },
    [apply],
  );

  const grouped = useMemo(() => {
    const map = new Map<Stage, PipelineCard[]>();
    for (const stage of STAGES) map.set(stage, []);
    for (const card of cards) map.get(card.stage)?.push(card);
    for (const list of map.values()) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return map;
  }, [cards]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = film.trim();
    if (!name || busy) return;
    const ok = await send({ action: "create", card: { film: name, demand: demand === "" ? null : demand, note } });
    if (ok) {
      setFilm("");
      setDemand("");
      setNote("");
    }
  };

  const move = (card: PipelineCard, stage: Stage | null) => {
    if (!stage || busy) return;
    void send({ action: "move", id: card.id, stage });
  };

  const remove = (card: PipelineCard) => {
    if (busy) return;
    void send({ action: "delete", id: card.id });
  };

  const saveLink = (card: PipelineCard, value: string) => {
    void send({ action: "update", id: card.id, patch: { videoId: value } });
  };

  // Arabic counts change shape with the number, so the line is built rather than filled.
  const totalLine = (n: number): string =>
    n === 0 ? text.totalNone : n === 1 ? text.totalOne : n <= 10 ? fill(text.totalFew, { n }) : fill(text.totalMany, { n });

  const storeNote =
    store === "kv" ? text.storeKv : store === "file" ? text.storeFile : store === "memory" ? text.storeMemory : "";

  return (
    <div className="space-y-4">
      <SectionHeading icon={KanbanSquare} title={text.title} subtitle={text.subtitle} />

      <Card>
        <CardContent className="space-y-3 p-4">
          <form onSubmit={add} className="flex flex-wrap items-end gap-2">
            <label className="min-w-[180px] flex-1 space-y-1">
              <span className="text-muted-foreground block text-[11px] font-bold">{text.addFilm}</span>
              <input
                value={film}
                onChange={(e) => setFilm(e.target.value)}
                placeholder={text.addFilmHint}
                className="bg-background border-border/80 focus:border-brand w-full rounded-xl border px-3 py-2 text-sm outline-none"
                dir="auto"
              />
            </label>
            <label className="w-32 space-y-1">
              <span className="text-muted-foreground block text-[11px] font-bold">{text.addDemand}</span>
              <input
                value={demand}
                onChange={(e) => setDemand(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                placeholder={text.addDemandHint}
                inputMode="numeric"
                className="bg-background border-border/80 focus:border-brand w-full rounded-xl border px-3 py-2 text-sm tabular-nums outline-none"
              />
            </label>
            <label className="min-w-[160px] flex-1 space-y-1">
              <span className="text-muted-foreground block text-[11px] font-bold">{text.addNote}</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="bg-background border-border/80 focus:border-brand w-full rounded-xl border px-3 py-2 text-sm outline-none"
                dir="auto"
              />
            </label>
            <Button type="submit" disabled={busy || !film.trim()}>
              <Plus className="size-3.5" />
              {busy ? text.saving : text.add}
            </Button>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-[11px] leading-relaxed">{text.hint}</p>
            <p className="text-muted-foreground text-[11px] font-semibold">{totalLine(cards.length)}</p>
          </div>
          {storeNote ? (
            <p
              className={cn(
                "rounded-lg px-3 py-2 text-[11px] leading-relaxed",
                store === "memory" ? "bg-danger/10 text-danger" : "bg-muted/60 text-muted-foreground",
              )}
            >
              {storeNote}
            </p>
          ) : null}
          {failed ? <p className="text-danger text-[11px] font-bold">{text.loadError}</p> : null}
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {STAGES.map((stage) => {
          const list = grouped.get(stage) ?? [];
          return (
            <section
              key={stage}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver((s) => (s === stage ? null : s))}
              onDrop={(e) => {
                e.preventDefault();
                const id = dragging ?? e.dataTransfer.getData("text/plain");
                setOver(null);
                setDragging(null);
                const card = cards.find((c) => c.id === id);
                if (card) move(card, stage);
              }}
              className={cn(
                "bg-muted/40 rounded-2xl border p-2.5 transition-colors",
                over === stage ? "border-brand bg-brand/5" : "border-border/60",
              )}
            >
              <header className="flex items-center justify-between px-1 pb-2">
                <h3 className="text-xs font-extrabold">{text[STAGE_LABEL[stage]]}</h3>
                <span className="bg-card text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums">
                  {list.length}
                </span>
              </header>

              <div className="space-y-2">
                {list.length === 0 ? (
                  <p className="text-muted-foreground rounded-xl border border-dashed px-2 py-6 text-center text-[10px]">
                    {text.emptyColumn}
                  </p>
                ) : null}

                {list.map((card) => {
                  const hit = cover(card.film);
                  const days = daysInStage(card);
                  const stuck = isStuck(card);
                  return (
                    <article
                      key={card.id}
                      draggable
                      onDragStart={(e) => {
                        setDragging(card.id);
                        e.dataTransfer.setData("text/plain", card.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => setDragging(null)}
                      className={cn(
                        "bg-card cursor-grab rounded-xl border p-2.5 shadow-sm active:cursor-grabbing",
                        dragging === card.id ? "opacity-50" : "border-border/70",
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-xs font-extrabold leading-snug" dir="auto">
                          {card.film}
                        </p>
                        <GripVertical className="text-muted-foreground size-3.5 shrink-0" />
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        {card.demand === null ? (
                          <span className="text-muted-foreground text-[10px]">{text.noDemand}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <GradeChip value={card.demand} />
                            <span className="text-muted-foreground text-[10px] font-semibold">{text.demandLabel}</span>
                          </span>
                        )}
                        <span className="text-muted-foreground text-[10px] font-semibold">
                          {days === 0 ? text.today : fill(text.days, { n: days })}
                        </span>
                      </div>

                      {stuck ? (
                        <p className="bg-warning/12 text-warning mt-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold">
                          {fill(text.stuck, { n: days })}
                        </p>
                      ) : null}

                      {card.note ? (
                        <p className="text-muted-foreground mt-1 line-clamp-2 text-[10px]" dir="auto">
                          {card.note}
                        </p>
                      ) : null}

                      {hit ? (
                        <div className="mt-1.5" title={text.ownNote}>
                          <CoverBadge hit={hit} unknown={archiveUnknown} compact />
                        </div>
                      ) : null}

                      {card.stage === "uploaded" ? (
                        card.videoId ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-bold">
                            <Link href={`/outliers/${card.videoId}`} className="text-brand inline-flex items-center gap-1">
                              <Activity className="size-3" />
                              {text.stats}
                            </Link>
                            <a
                              href={`https://www.youtube.com/watch?v=${card.videoId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted-foreground inline-flex items-center gap-1"
                            >
                              <ExternalLink className="size-3" />
                              YouTube
                            </a>
                          </div>
                        ) : (
                          <form
                            className="mt-1.5 flex gap-1"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const input = e.currentTarget.elements.namedItem("link") as HTMLInputElement | null;
                              if (input?.value.trim()) saveLink(card, input.value);
                            }}
                          >
                            <input
                              name="link"
                              placeholder={text.pasteLink}
                              className="bg-background border-border/80 focus:border-brand min-w-0 flex-1 rounded-lg border px-1.5 py-1 text-[10px] outline-none"
                              dir="ltr"
                            />
                            <Button type="submit" size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]">
                              {text.save}
                            </Button>
                          </form>
                        )
                      ) : null}

                      <div className="mt-1.5 flex items-center justify-between border-t border-border/60 pt-1.5">
                        <div className="flex gap-0.5">
                          <button
                            type="button"
                            aria-label={text.movePrev}
                            title={text.movePrev}
                            disabled={busy || !prevStage(card.stage)}
                            onClick={() => move(card, prevStage(card.stage))}
                            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1 disabled:opacity-30"
                          >
                            <ArrowRight className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={text.moveNext}
                            title={text.moveNext}
                            disabled={busy || !nextStage(card.stage)}
                            onClick={() => move(card, nextStage(card.stage))}
                            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md p-1 disabled:opacity-30"
                          >
                            <ArrowLeft className="size-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label={text.remove}
                          title={text.remove}
                          disabled={busy}
                          onClick={() => remove(card)}
                          className="text-muted-foreground hover:bg-danger/10 hover:text-danger rounded-md p-1 disabled:opacity-30"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {loading ? <p className="text-muted-foreground text-center text-[11px]">…</p> : null}
    </div>
  );
}
