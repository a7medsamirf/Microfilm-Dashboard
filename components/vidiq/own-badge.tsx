"use client";

import { Check, Plus } from "lucide-react";
import { usePrefs } from "@/components/prefs";
import { fmtCompact } from "@/lib/format";
import type { ArchiveHit } from "@/lib/archive";

export const ownTexts = {
  ar: {
    have: "عندك",
    fresh: "جديد",
    unknown: "—",
    haveTitle: "عندك فيديو عن الفيلم ده: {title} — {views} مشاهدة",
    freshTitle: "مفيش فيديو عندك بالفيلم ده، فهو جديد عليك",
    unknownTitle: "مش قادر يقرا أرشيفك دلوقتي، فالشارة مش بتقول جديد ولا عندك",
    open: "افتح الفيديو",
    freshOnly: "جديد بس",
    freshOnlyOn: "جديد بس ✓",
    hidden: "مخفي {n} نتيجة عندك. اقفل «جديد بس» لو عايز تشوفهم.",
    freshEmpty: "كل نتايج الباب ده عندك أصلاً.",
    showAll: "وريهم",
  },
  en: {
    have: "You have it",
    fresh: "New",
    unknown: "—",
    haveTitle: "You already covered this film: {title} — {views} views",
    freshTitle: "No upload of yours names this film, so it is new to you",
    unknownTitle: "Your archive did not load, so this badge says neither new nor covered",
    open: "Open the video",
    freshOnly: "New only",
    freshOnlyOn: "New only ✓",
    hidden: "{n} results hidden because you already have them. Turn «New only» off to see them.",
    freshEmpty: "Every result in this tab is one you already covered.",
    showAll: "Show them",
  },
} as const;

export function fill(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

/**
 * "عندك" or "جديد" for one search result, one keyword or one card.
 * When covered, it links to his own upload so the claim can be checked in one click.
 */
export function CoverBadge({
  hit,
  unknown = false,
  className,
  compact = false,
}: {
  hit: ArchiveHit | null;
  unknown?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const { lang } = usePrefs();
  const text = ownTexts[lang];
  const base =
    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold leading-5";
  const size = compact ? "px-1.5" : "px-2";

  if (unknown) {
    return (
      <span
        className={`${base} ${size} border-border text-muted-foreground ${className ?? ""}`}
        title={text.unknownTitle}
      >
        {text.unknown}
      </span>
    );
  }

  if (!hit) {
    return (
      <span
        className={`${base} ${size} border-border bg-muted/70 text-muted-foreground ${className ?? ""}`}
        title={text.freshTitle}
      >
        <Plus className="size-3" />
        {text.fresh}
      </span>
    );
  }

  return (
    <a
      href={`https://www.youtube.com/watch?v=${hit.video.id}`}
      target="_blank"
      rel="noreferrer"
      title={fill(text.haveTitle, { title: hit.video.title, views: fmtCompact(hit.video.views, lang) })}
      className={`${base} ${size} border-success/40 bg-success/12 text-success hover:bg-success/20 transition-colors ${className ?? ""}`}
    >
      <Check className="size-3" />
      {text.have}
      {compact ? null : <span className="opacity-75">· {fmtCompact(hit.video.views, lang)}</span>}
    </a>
  );
}
