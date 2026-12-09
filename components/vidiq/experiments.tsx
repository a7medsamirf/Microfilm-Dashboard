"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, FlaskConical, Plus, Trash2, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { GradeBar } from "@/components/vidiq/grade";
import { cn } from "@/lib/utils";
import {
  MIN_TESTS_FOR_PATTERNS,
  TEST_KINDS,
  THUMB_TYPES,
  type Experiment,
  type Patterns,
  type Shape,
  type TestKind,
  type ThumbType,
} from "@/lib/experiments";
import type { StoreKind } from "@/lib/store";

export const expTexts = {
  ar: {
    title: "سجل التجارب",
    subtitle: "كل اختبار عنوان أو مصغرة، مين كسب، ونسبة الضغط قبل وبعد",
    newTest: "اختبار جديد",
    video: "لينك الفيديو أو الـ ID",
    videoHint: "https://youtube.com/watch?v=…",
    videoTitle: "عنوان الفيديو (اختياري)",
    kind: "نوع الاختبار",
    kindTitle: "عنوان",
    kindThumb: "مصغرة",
    kindBoth: "عنوان + مصغرة",
    variants: "النسخ اللي جربتها",
    variantA: "النسخة أ",
    variantB: "النسخة ب",
    variantC: "النسخة ج",
    addVariant: "نسخة تالتة",
    winner: "اللي كسب",
    winnerPick: "اختار النسخة اللي كسبت",
    thumbType: "نوع الصورة",
    ctrBefore: "نسبة الضغط قبل (٪)",
    ctrAfter: "بعد (٪)",
    ended: "تاريخ نهاية الاختبار",
    note: "ملاحظة (اختياري)",
    save: "احفظ الاختبار",
    saving: "بيحفظ…",
    cancel: "إلغاء",
    invalid: "لازم فيديو ونسختين على الأقل ونسخة كسبت.",
    log: "الاختبارات المسجلة",
    empty: "مفيش اختبارات مسجلة لسه. أول اختبار تعمله سجّله هنا وهتبدأ تشوف أنماط.",
    won: "كسب",
    lost: "خسر",
    lift: "الفرق {n} نقطة",
    noCtr: "من غير نسبة ضغط",
    remove: "امسح الاختبار",
    patterns: "الأنماط",
    patternsSub: "أنهي شكل عنوان وأنهي نوع صورة بيكسبوا أكتر عندك",
    tooFew: "لسه بدري على الأنماط: مسجّل {n} اختبار من {min}. كمّل لـ {min} وتبدأ الأرقام تقول حاجة.",
    shapeCol: "شكل العنوان",
    thumbCol: "نوع الصورة",
    winsCol: "كسب / اتجرّب",
    rateCol: "نسبة الكسب",
    ctrSummary: "نسبة الضغط: متوسط {before}٪ قبل، {after}٪ بعد، على {n} اختبار",
    noCtrSummary: "مفيش اختبارات فيها نسبة ضغط قبل وبعد.",
    shapeQuestion: "سؤال",
    shapeNumbered: "رقم في الأول",
    shapeEnding: "شرح نهاية",
    shapeMoment: "لحظة/قبل ما",
    shapeFilmFirst: "يبدأ بـ«ملخص فيلم»",
    shapeShort: "عنوان قصير (٤٥ حرف أو أقل)",
    shapePipe: "فيه |",
    thumbFace: "وجه قريب",
    thumbScene: "مشهد من الفيلم",
    thumbCharacter: "شخصية + خلفية",
    thumbGraphic: "جرافيك/نص",
    thumbDark: "مشهد مظلم",
    heuristic: "تصنيف شكل العنوان تقريبي على الكلمات، مش حكم على العنوان. الرقم اللي جنبه هو اللي اتحقق منه.",
    storeKv: "محفوظ في المخزن المشترك (KV).",
    storeFile: "محفوظ في ملف على السيرفر (data/store). على Vercel الملفات مش بتتحفظ.",
    storeMemory: "محفوظ في ذاكرة السيرفر بس — ممكن يضيع لو السيرفر عمل restart.",
    openStats: "إحصائيات الفيديو",
  },
  en: {
    title: "A/B log",
    subtitle: "Every title or thumbnail test, which variant won, and the CTR before and after",
    newTest: "New test",
    video: "Video link or id",
    videoHint: "https://youtube.com/watch?v=…",
    videoTitle: "Video title (optional)",
    kind: "Test type",
    kindTitle: "Title",
    kindThumb: "Thumbnail",
    kindBoth: "Title + thumbnail",
    variants: "The variants you tested",
    variantA: "Variant A",
    variantB: "Variant B",
    variantC: "Variant C",
    addVariant: "Third variant",
    winner: "Winner",
    winnerPick: "Pick the variant that won",
    thumbType: "Image type",
    ctrBefore: "CTR before (%)",
    ctrAfter: "After (%)",
    ended: "Test end date",
    note: "Note (optional)",
    save: "Save the test",
    saving: "Saving…",
    cancel: "Cancel",
    invalid: "A video, at least two variants, and a winner are required.",
    log: "Logged tests",
    empty: "No tests logged yet. Log the first one and the patterns start filling in.",
    won: "Won",
    lost: "Lost",
    lift: "{n} points",
    noCtr: "No CTR recorded",
    remove: "Delete test",
    patterns: "Patterns",
    patternsSub: "Which title shape and which thumbnail type win for you",
    tooFew: "Too early for patterns: {n} of {min} tests logged. Reach {min} and the numbers start saying something.",
    shapeCol: "Title shape",
    thumbCol: "Thumbnail type",
    winsCol: "Won / tested",
    rateCol: "Win rate",
    ctrSummary: "CTR: {before}% before, {after}% after, across {n} tests",
    noCtrSummary: "No test carries a before/after CTR pair yet.",
    shapeQuestion: "Question",
    shapeNumbered: "Number up front",
    shapeEnding: "Ending explained",
    shapeMoment: "Moment / before-it-happens",
    shapeFilmFirst: "Starts with «ملخص فيلم»",
    shapeShort: "Short title (45 chars or less)",
    shapePipe: "Contains |",
    thumbFace: "Close-up face",
    thumbScene: "Scene from the film",
    thumbCharacter: "Character on background",
    thumbGraphic: "Graphic / text",
    thumbDark: "Dark scene",
    heuristic: "The title-shape grouping is a word-level approximation, not a verdict on the title. The number next to it is what was measured.",
    storeKv: "Stored in the shared KV store.",
    storeFile: "Stored in a file on the server (data/store). Vercel does not keep files.",
    storeMemory: "In this server instance's memory only — it can be lost on a restart.",
    openStats: "Video stats",
  },
} as const;

const KIND_LABEL: Record<TestKind, "kindTitle" | "kindThumb" | "kindBoth"> = {
  title: "kindTitle",
  thumbnail: "kindThumb",
  both: "kindBoth",
};

const SHAPE_LABEL: Record<Shape, keyof (typeof expTexts)["en"]> = {
  question: "shapeQuestion",
  numbered: "shapeNumbered",
  ending: "shapeEnding",
  moment: "shapeMoment",
  filmFirst: "shapeFilmFirst",
  short: "shapeShort",
  pipe: "shapePipe",
};

const THUMB_LABEL: Record<ThumbType, keyof (typeof expTexts)["en"]> = {
  face: "thumbFace",
  scene: "thumbScene",
  character: "thumbCharacter",
  graphic: "thumbGraphic",
  dark: "thumbDark",
};

function fill(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

const inputClass =
  "bg-background border-border/80 focus:border-brand w-full rounded-xl border px-3 py-2 text-sm outline-none";

export function ExperimentsBoard() {
  const { lang } = usePrefs();
  const text = expTexts[lang];

  const [tests, setTests] = useState<Experiment[]>([]);
  const [patterns, setPatterns] = useState<Patterns | null>(null);
  const [store, setStore] = useState<StoreKind | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);

  const [link, setLink] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [kind, setKind] = useState<TestKind>("title");
  const [labels, setLabels] = useState<string[]>(["", ""]);
  const [types, setTypes] = useState<Array<ThumbType | "">>(["", ""]);
  const [winner, setWinner] = useState<number | null>(null);
  const [ctrBefore, setCtrBefore] = useState("");
  const [ctrAfter, setCtrAfter] = useState("");
  const [endedAt, setEndedAt] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");

  const apply = useCallback((next: { tests: Experiment[]; patterns: Patterns; store: StoreKind }) => {
    setTests(next.tests);
    setPatterns(next.patterns);
    setStore(next.store);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/experiments", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      apply((await res.json()) as { tests: Experiment[]; patterns: Patterns; store: StoreKind });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setLink("");
    setVideoTitle("");
    setKind("title");
    setLabels(["", ""]);
    setTypes(["", ""]);
    setWinner(null);
    setCtrBefore("");
    setCtrAfter("");
    setNote("");
    setOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // Empty variant rows are dropped, so the winner's position is remapped to the
    // surviving list rather than trusted as-is.
    const filled = labels
      .map((label, i) => ({ label: label.trim(), type: types[i], at: i }))
      .filter((v) => v.label.length > 0);
    const winnerPos = winner === null ? -1 : filled.findIndex((v) => v.at === winner);
    if (!link.trim() || filled.length < 2 || winnerPos < 0) {
      setError(true);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/experiments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "create",
          test: {
            videoId: link.trim(),
            videoTitle,
            kind,
            variants: filled.map((v) => ({ label: v.label, ...(v.type ? { type: v.type } : {}) })),
            winner: winnerPos,
            ctrBefore,
            ctrAfter,
            endedAt,
            note,
          },
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      apply((await res.json()) as { tests: Experiment[]; patterns: Patterns; store: StoreKind });
      reset();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/experiments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      if (res.ok) apply((await res.json()) as { tests: Experiment[]; patterns: Patterns; store: StoreKind });
    } finally {
      setBusy(false);
    }
  };

  const storeNote = store === "kv" ? text.storeKv : store === "file" ? text.storeFile : store === "memory" ? text.storeMemory : "";
  const showThumb = kind !== "title";

  return (
    <div className="space-y-4">
      <SectionHeading icon={FlaskConical} title={text.title} subtitle={text.subtitle} />

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">{text.newTest}</h2>
            <Button type="button" variant={open ? "ghost" : "default"} size="sm" onClick={() => setOpen((v) => !v)}>
              <Plus className="size-3.5" />
              {open ? text.cancel : text.newTest}
            </Button>
          </div>

          {open ? (
            <form onSubmit={submit} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.video}</span>
                  <input
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder={text.videoHint}
                    className={inputClass}
                    dir="ltr"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.videoTitle}</span>
                  <input value={videoTitle} onChange={(e) => setVideoTitle(e.target.value)} className={inputClass} dir="auto" />
                </label>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <label className="space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.kind}</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as TestKind)}
                    className={inputClass}
                  >
                    {TEST_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {text[KIND_LABEL[k]]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.ended}</span>
                  <input type="date" value={endedAt} onChange={(e) => setEndedAt(e.target.value)} className={inputClass} dir="ltr" />
                </label>
                <label className="w-28 space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.ctrBefore}</span>
                  <input value={ctrBefore} onChange={(e) => setCtrBefore(e.target.value.replace(/[^\d.]/g, ""))} className={inputClass} dir="ltr" />
                </label>
                <label className="w-28 space-y-1">
                  <span className="text-muted-foreground block text-[11px] font-bold">{text.ctrAfter}</span>
                  <input value={ctrAfter} onChange={(e) => setCtrAfter(e.target.value.replace(/[^\d.]/g, ""))} className={inputClass} dir="ltr" />
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-muted-foreground block text-[11px] font-bold">{text.variants}</span>
                {labels.map((label, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground w-16 shrink-0 text-[11px] font-bold">
                      {i === 0 ? text.variantA : i === 1 ? text.variantB : text.variantC}
                    </span>
                    <input
                      value={label}
                      onChange={(e) => setLabels((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
                      className={cn(inputClass, "min-w-0 flex-1")}
                      dir="auto"
                    />
                    {showThumb ? (
                      <select
                        value={types[i] ?? ""}
                        onChange={(e) => setTypes((prev) => prev.map((v, idx) => (idx === i ? (e.target.value as ThumbType | "") : v)))}
                        className="bg-background border-border/80 w-36 rounded-xl border px-2 py-2 text-xs outline-none"
                      >
                        <option value="">{text.thumbType}</option>
                        {THUMB_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {text[THUMB_LABEL[t]]}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold">
                      <input
                        type="radio"
                        name="winner"
                        checked={winner === i}
                        onChange={() => setWinner(i)}
                        className="accent-brand"
                      />
                      {text.winner}
                    </label>
                  </div>
                ))}
                {labels.length < 3 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setLabels((prev) => [...prev, ""]);
                      setTypes((prev) => [...prev, ""]);
                    }}
                    className="text-brand inline-flex items-center gap-1 text-[11px] font-bold"
                  >
                    <Plus className="size-3" />
                    {text.addVariant}
                  </button>
                ) : null}
              </div>

              <label className="block space-y-1">
                <span className="text-muted-foreground block text-[11px] font-bold">{text.note}</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} dir="auto" />
              </label>

              {error ? <p className="text-danger text-[11px] font-bold">{text.invalid}</p> : null}

              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? text.saving : text.save}
                </Button>
                <Button type="button" variant="ghost" onClick={reset}>
                  {text.cancel}
                </Button>
              </div>
            </form>
          ) : null}

          {storeNote ? <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px]">{storeNote}</p> : null}
        </CardContent>
      </Card>

      {patterns ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div>
              <h2 className="text-sm font-extrabold">{text.patterns}</h2>
              <p className="text-muted-foreground text-[11px]">{text.patternsSub}</p>
            </div>

            {patterns.tests < MIN_TESTS_FOR_PATTERNS ? (
              <p className="bg-warning/12 text-warning rounded-lg px-3 py-2 text-[11px] font-semibold">
                {fill(text.tooFew, { n: patterns.tests, min: MIN_TESTS_FOR_PATTERNS })}
              </p>
            ) : null}

            <p className="text-[11px] font-semibold">
              {patterns.ctrTests > 0 && patterns.avgBefore !== null && patterns.avgAfter !== null
                ? fill(text.ctrSummary, {
                    before: patterns.avgBefore,
                    after: patterns.avgAfter,
                    n: patterns.ctrTests,
                  })
                : text.noCtrSummary}
              {patterns.lift !== null ? (
                <span className={cn("ms-2 inline-flex items-center gap-1 font-extrabold", patterns.lift >= 0 ? "text-success" : "text-danger")}>
                  <TrendingUp className="size-3" />
                  {fill(text.lift, { n: patterns.lift > 0 ? `+${patterns.lift}` : patterns.lift })}
                </span>
              ) : null}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              {[
                { key: "shapes" as const, title: text.shapeCol, rows: patterns.shapes.map((r) => ({ label: text[SHAPE_LABEL[r.shape]], ...r })) },
                { key: "thumbs" as const, title: text.thumbCol, rows: patterns.thumbs.map((r) => ({ label: text[THUMB_LABEL[r.type]], ...r })) },
              ].map((group) => (
                <div key={group.key} className="space-y-2">
                  <h3 className="text-muted-foreground text-[11px] font-extrabold">{group.title}</h3>
                  {group.rows.length === 0 ? (
                    <p className="text-muted-foreground text-[11px]">—</p>
                  ) : (
                    group.rows.map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-[11px] font-semibold">
                          <span dir="auto">{row.label}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {row.wins}/{row.seen} · <span className="text-foreground font-extrabold">{row.rate}%</span>
                          </span>
                        </div>
                        <GradeBar value={row.rate} />
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>

            <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">{text.heuristic}</p>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-2">
        <h2 className="text-sm font-extrabold">{text.log}</h2>
        {loading ? <p className="text-muted-foreground text-[11px]">…</p> : null}
        {!loading && tests.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-center text-[11px]">{text.empty}</p>
        ) : null}
        {tests.map((test) => {
          const lift =
            test.ctrBefore !== null && test.ctrAfter !== null
              ? Math.round((test.ctrAfter - test.ctrBefore) * 100) / 100
              : null;
          return (
            <Card key={test.id}>
              <CardContent className="space-y-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a
                      href={`https://www.youtube.com/watch?v=${test.videoId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-brand inline-flex items-center gap-1 text-xs font-extrabold"
                      dir="auto"
                    >
                      {test.videoTitle || test.videoId}
                      <ExternalLink className="size-3" />
                    </a>
                    <p className="text-muted-foreground text-[10px]">{test.endedAt}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary">{text[KIND_LABEL[test.kind]]}</Badge>
                    <a href={`/outliers/${test.videoId}`} className="text-brand text-[10px] font-bold">
                      {text.openStats}
                    </a>
                    <button
                      type="button"
                      aria-label={text.remove}
                      title={text.remove}
                      onClick={() => void remove(test.id)}
                      className="text-muted-foreground hover:bg-danger/10 hover:text-danger rounded-md p-1"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                <ul className="space-y-1">
                  {test.variants.map((variant, i) => (
                    <li
                      key={`${variant.label}-${i}`}
                      className={cn(
                        "flex items-start gap-1.5 rounded-lg px-2 py-1 text-[11px]",
                        i === test.winner ? "bg-success/10 text-success font-bold" : "text-muted-foreground",
                      )}
                    >
                      {i === test.winner ? <Check className="mt-0.5 size-3 shrink-0" /> : <span className="mt-1 size-3 shrink-0" />}
                      <span className="min-w-0" dir="auto">
                        {variant.label}
                        {variant.type ? <span className="opacity-70"> · {text[THUMB_LABEL[variant.type]]}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="text-[11px] font-semibold tabular-nums">
                  {test.ctrBefore === null || test.ctrAfter === null ? (
                    <span className="text-muted-foreground">{text.noCtr}</span>
                  ) : (
                    <>
                      <span className="text-muted-foreground">
                        {test.ctrBefore}% → {test.ctrAfter}%
                      </span>
                      {lift !== null ? (
                        <span className={cn("ms-2 font-extrabold", lift >= 0 ? "text-success" : "text-danger")}>
                          {fill(text.lift, { n: lift > 0 ? `+${lift}` : lift })}
                        </span>
                      ) : null}
                    </>
                  )}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
