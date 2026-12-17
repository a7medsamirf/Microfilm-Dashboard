"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Clock,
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
    addStage: "هيبدأ في",
    addHere: "ضيف كارت هنا",
    stageIdea: "فكرة",
    stageScript: "سكريبت",
    stageVoice: "صوت",
    stageEdit: "مونتاج",
    stageUploaded: "مرفوع",
    descIdea: "أفلام لسه بتفكر فيها، ومحتاجة قرار تبدأ ولا لأ.",
    descScript: "أفلام بتكتب سكريبتها دلوقتي.",
    descVoice: "السكريبت خلص ومستني التسجيل.",
    descEdit: "الصوت متسجل، فاضل المونتاج.",
    descUploaded: "نزلت على القناة. حط اللينك عشان أرقامها توصلك.",
    demandLabel: "طلب",
    noDemand: "مفيش طلب مسجّل",
    stuck: "واقف من {n} يوم",
    stuckHint: "حرّكه لللي بعده أو بطّل شغل عليه",
    today: "النهاردة",
    days: "من {n} يوم",
    moveNext: "انقل لـ {stage}",
    movePrev: "رجّعه",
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
    hint: "اسحب الكارت للعمود اللي بعده، أو دوس «انقل لـ» اللي جواه. أول ما الفيديو يترفع حط اللينك في كارت «مرفوع» عشان يوصلك بإحصائياته.",
    ownNote: "عندك نسخة من الفيلم ده بالفعل — شوف الفيديو قبل ما تعمله تاني.",
    step: "المرحلة {n} من {total}",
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
    addStage: "Starts in",
    addHere: "Add a card here",
    stageIdea: "Idea",
    stageScript: "Script",
    stageVoice: "Voice",
    stageEdit: "Edit",
    stageUploaded: "Uploaded",
    descIdea: "Films you are still thinking about, that need a yes or a no.",
    descScript: "Films whose script you are writing now.",
    descVoice: "Script done, waiting to be recorded.",
    descEdit: "Voice is recorded, the edit is what is left.",
    descUploaded: "Live on the channel. Paste the link so its numbers come through.",
    demandLabel: "demand",
    noDemand: "No demand score yet",
    stuck: "Stuck {n} days",
    stuckHint: "Move it on, or drop it",
    today: "Today",
    days: "{n}d in stage",
    moveNext: "Move to {stage}",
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
    hint: "Drag a card to the next column, or press the «Move to» button on it. Once the video is up, paste its link into the card in Uploaded so it connects to its stats.",
    ownNote: "You already have this film — open your video before making it again.",
    step: "Stage {n} of {total}",
  },
} as const;

/**
 * A colour per stage, carried through the column, the count and the card's edge.
 *
 * The five are a progression, not five unrelated colours: slate for something not started,
 * blue while writing, teal once the voice exists, amber while it is being cut, green when it
 * is up. They are picked so the pairs a red-green colour deficiency confuses (teal against
 * green, amber against green) are never the only difference: every column also carries its
 * number, 1 to 5, so the order is readable without seeing the hue at all.
 */
const STAGE_STYLE: Record<
  Stage,
  { chip: string; bar: string; text: string; soft: string; edge: string }
> = {
  idea: {
    chip: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
    bar: "bg-slate-500",
    text: "text-slate-700 dark:text-slate-300",
    soft: "bg-slate-500/10",
    edge: "border-s-slate-500",
  },
  script: {
    chip: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
    bar: "bg-blue-500",
    text: "text-blue-700 dark:text-blue-300",
    soft: "bg-blue-500/10",
    edge: "border-s-blue-500",
  },
  voice: {
    chip: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
    bar: "bg-teal-500",
    text: "text-teal-700 dark:text-teal-300",
    soft: "bg-teal-500/10",
    edge: "border-s-teal-500",
  },
  edit: {
    chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    soft: "bg-amber-500/10",
    edge: "border-s-amber-500",
  },
  uploaded: {
    chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    soft: "bg-emerald-500/10",
    edge: "border-s-emerald-500",
  },
};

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

const STAGE_DESC = {
  idea: "descIdea",
  script: "descScript",
  voice: "descVoice",
  edit: "descEdit",
  uploaded: "descUploaded",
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
  const [addStage, setAddStage] = useState<Stage>("idea");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);

  const filmInput = useRef<HTMLInputElement | null>(null);
  const formTop = useRef<HTMLFormElement | null>(null);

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
    const ok = await send({
      action: "create",
      card: { film: name, demand: demand === "" ? null : demand, note, stage: addStage },
    });
    if (ok) {
      setFilm("");
      setDemand("");
      setNote("");
    }
  };

  /** The empty column's button: put the form into that stage and go straight to the field. */
  const startIn = (stage: Stage) => {
    setAddStage(stage);
    formTop.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => filmInput.current?.focus(), 120);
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
          <form ref={formTop} onSubmit={add} className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[180px] flex-1 space-y-1">
                <span className="text-muted-foreground block text-[11px] font-bold">{text.addFilm}</span>
                <input
                  ref={filmInput}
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
            </div>

            {/* The stage the new card lands in, so a card can be added straight into a column. */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground text-[11px] font-bold">{text.addStage}</span>
              {STAGES.map((stage) => {
                const active = addStage === stage;
                const s = STAGE_STYLE[stage];
                return (
                  <button
                    key={stage}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAddStage(stage)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors",
                      active
                        ? cn(s.chip, "border-transparent")
                        : "border-border/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className={cn("size-1.5 rounded-full", active ? s.bar : "bg-current opacity-40")} />
                    {text[STAGE_LABEL[stage]]}
                  </button>
                );
              })}
            </div>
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
        {STAGES.map((stage, index) => {
          const list = grouped.get(stage) ?? [];
          const s = STAGE_STYLE[stage];
          const next = nextStage(stage);
          return (
            <section
              key={stage}
              aria-label={`${text[STAGE_LABEL[stage]]} — ${fill(text.step, { n: index + 1, total: STAGES.length })}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver((current) => (current === stage ? null : current))}
              onDrop={(e) => {
                e.preventDefault();
                const id = dragging ?? e.dataTransfer.getData("text/plain");
                setOver(null);
                setDragging(null);
                const card = cards.find((c) => c.id === id);
                if (card) move(card, stage);
              }}
              className={cn(
                "overflow-hidden rounded-2xl border transition-colors",
                over === stage ? "border-brand bg-brand/5" : "border-border/60 bg-muted/40",
              )}
            >
              {/* The stage's colour, as a rail across the top of its column. */}
              <div className={cn("h-[3px] w-full", s.bar)} />

              <div className="p-2.5">
                <header className="flex items-center justify-between gap-2 px-0.5 pb-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {/*
                      A five-dot stepper rather than a second number: it says where the
                      column sits in the pipeline without competing with the card count, and
                      it survives a colour deficiency because the dot count carries it.
                    */}
                    <span className="flex shrink-0 items-center gap-[3px]" aria-hidden>
                      {STAGES.map((step, j) => (
                        <span key={step} className={cn("size-1.5 rounded-full", j <= index ? s.bar : "bg-border")} />
                      ))}
                    </span>
                    <h3 className={cn("truncate text-xs font-extrabold", s.text)}>{text[STAGE_LABEL[stage]]}</h3>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums",
                      list.length > 0 ? s.chip : "bg-card text-muted-foreground",
                    )}
                  >
                    {list.length}
                  </span>
                </header>

                <div className="space-y-2">
                  {list.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/80 px-2 py-4 text-center">
                      <p className="text-muted-foreground text-[10px] leading-relaxed">{text[STAGE_DESC[stage]]}</p>
                      <button
                        type="button"
                        onClick={() => startIn(stage)}
                        className={cn(
                          "mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors",
                          s.soft,
                          s.text,
                          "hover:brightness-95",
                        )}
                      >
                        <Plus className="size-3" />
                        {text.addHere}
                      </button>
                    </div>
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
                          "bg-card cursor-grab rounded-xl border border-border/70 border-s-[3px] p-2.5 shadow-sm active:cursor-grabbing",
                          s.edge,
                          dragging === card.id ? "opacity-50" : "",
                        )}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <p className="text-xs font-extrabold leading-snug" dir="auto">
                            {card.film}
                          </p>
                          <GripVertical className="text-muted-foreground size-3.5 shrink-0" />
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {card.demand === null ? (
                            <span className="text-muted-foreground text-[10px]">{text.noDemand}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <GradeChip value={card.demand} />
                              <span className="text-muted-foreground text-[10px] font-semibold">{text.demandLabel}</span>
                            </span>
                          )}
                          <span className="text-muted-foreground inline-flex items-center gap-0.5 text-[10px] font-semibold">
                            <Clock className="size-3" />
                            {days === 0 ? text.today : fill(text.days, { n: days })}
                          </span>
                        </div>

                        {/* Normal or stuck, and what to do about it, without opening the card. */}
                        {stuck ? (
                          <div className="bg-warning/12 mt-1.5 rounded-md px-1.5 py-1">
                            <p className="text-warning text-[10px] font-bold">{fill(text.stuck, { n: days })}</p>
                            <p className="text-warning/80 text-[10px]">{text.stuckHint}</p>
                          </div>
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

                        {/* The next action, named, so moving a card is never a guess about an arrow. */}
                        {next ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => move(card, next)}
                            className={cn(
                              "mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-border/70 py-1 text-[10px] font-bold transition-colors hover:bg-muted disabled:opacity-40",
                              s.text,
                            )}
                          >
                            {fill(text.moveNext, { stage: text[STAGE_LABEL[next]] })}
                            <ArrowLeft className="size-3 rtl:block ltr:hidden" />
                            <ArrowRight className="size-3 ltr:block rtl:hidden" />
                          </button>
                        ) : null}

                        <div className="mt-1.5 flex items-center justify-between border-t border-border/60 pt-1.5">
                          <button
                            type="button"
                            aria-label={text.movePrev}
                            title={text.movePrev}
                            disabled={busy || !prevStage(card.stage)}
                            onClick={() => move(card, prevStage(card.stage))}
                            className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold disabled:opacity-30"
                          >
                            <ArrowRight className="size-3 rtl:block ltr:hidden" />
                            <ArrowLeft className="size-3 ltr:block rtl:hidden" />
                            {text.movePrev}
                          </button>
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

                {/* The same add path on a column that already has cards, so adding into a
                    specific stage never means scrolling back up to the form and picking it there. */}
                {list.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => startIn(stage)}
                    className={cn(
                      "mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border/70 py-1 text-[10px] font-bold transition-colors hover:bg-muted",
                      s.text,
                    )}
                  >
                    <Plus className="size-3" />
                    {text.addHere}
                  </button>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      {loading ? <p className="text-muted-foreground text-center text-[11px]">…</p> : null}
    </div>
  );
}
