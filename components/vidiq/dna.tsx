"use client";

import Link from "next/link";
import { Dna as DnaIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { SetupCard } from "@/components/vidiq/setup-card";
import { VideoThumb } from "@/components/vidiq/score";
import { ApiErrorCard, SourceNote } from "@/components/vidiq/source";
import { fmtCompact, fmtNumber } from "@/lib/format";
import type { Dict } from "@/lib/i18n";
import { MIN_BREAKOUTS, MIN_UPLOADS, type DnaPatterns } from "@/lib/dna";
import { cn } from "@/lib/utils";

export interface DnaBreakout {
  id: string;
  title: string;
  thumbnail?: string;
  views: number;
  multiple: number;
  ageDays: number;
  minutes: number;
}

export interface DnaChannelCard {
  id: string;
  title: string;
  subscribers: number | null;
  patterns: DnaPatterns;
  breakouts: DnaBreakout[];
}

export type DnaSource = "api" | "empty" | "none" | "error";

export function DnaBoard({
  own,
  channels,
  them,
  source,
  error,
  readOwn,
  readThem,
  hasChannels,
}: {
  own: DnaChannelCard | null;
  channels: DnaChannelCard[];
  /** Every tracked channel's videos pooled, for the side-by-side comparison. */
  them: DnaPatterns | null;
  source: DnaSource;
  error: { code: string; message?: string; reason?: string } | null;
  readOwn: number;
  readThem: number;
  hasChannels: boolean;
}) {
  const { t, lang } = usePrefs();
  const comparable = Boolean(them?.enough) && Boolean(own?.patterns.enough);

  return (
    <div className="space-y-4">
      <SectionHeading icon={DnaIcon} title={t("dna.title")} subtitle={t("dna.subtitle")} />

      <SourceNote
        text={
          source === "api"
            ? t("dna.fromApi", { n: fmtNumber(readThem, lang), u: fmtNumber(readOwn, lang) })
            : source === "empty"
              ? t("dna.fromEmpty")
              : source === "none"
                ? t("dna.fromNone")
                : t("dna.fromEmpty")
        }
      />

      {source === "none" ? <SetupCard /> : null}
      {source === "error" && error ? (
        <ApiErrorCard code={error.code} message={error.message} reason={error.reason} />
      ) : null}

      {source === "api" ? <SourceNote text={t("dna.rule")} /> : null}

      {source === "api" && !hasChannels ? (
        <Card className="border-brand/30 bg-brand/5">
          <CardContent className="space-y-2 p-5 text-sm">
            <p className="font-extrabold">{t("dna.noChannels")}</p>
            <Link href="/competitors" className="text-brand text-xs font-bold underline">
              {t("dna.addChannels")}
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {comparable && them && own ? <Comparison them={them} me={own.patterns} /> : null}

      {source === "api" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {own ? <ChannelCard card={own} mine /> : null}
          {channels.map((card) => (
            <ChannelCard key={card.id} card={card} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** One channel: its sample, its patterns when it has enough, and its biggest breakouts. */
function ChannelCard({ card, mine = false }: { card: DnaChannelCard; mine?: boolean }) {
  const { t, lang } = usePrefs();
  const p = card.patterns;
  const genreKey = p.genre ? (`dna.g.${p.genre}` as keyof Dict) : null;

  return (
    <Card className={cn("flex flex-col", mine && "border-brand/40")}>
      <CardContent className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold">{mine ? `${t("dna.own")} · ${card.title}` : card.title}</h3>
            <p className="text-muted-foreground text-[11px]">
              {card.subscribers === null ? "—" : fmtCompact(card.subscribers, lang)} ·{" "}
              {t("dna.sample", { u: fmtNumber(p.uploads, lang), b: fmtNumber(p.breakouts, lang) })}
            </p>
          </div>
          {p.enough ? (
            <Badge variant="success" className="shrink-0 text-[10px]">
              {t("dna.patterns")}
            </Badge>
          ) : null}
        </div>

        {!p.enough ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-3 text-[11px] leading-relaxed">
            {p.tooFewUploads
              ? t("dna.tooFewUploads", {
                  name: card.title,
                  u: fmtNumber(p.uploads, lang),
                  min: fmtNumber(MIN_UPLOADS, lang),
                })
              : t("dna.tooFewBreakouts", {
                  name: card.title,
                  u: fmtNumber(p.uploads, lang),
                  b: fmtNumber(p.breakouts, lang),
                  min: fmtNumber(MIN_BREAKOUTS, lang),
                })}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
            <Stat label={t("dna.length")} value={t("dna.minutes", { n: fmtNumber(p.medianMinutes, lang) })} />
            <Stat label={t("dna.shorts")} value={percent(p.shortShare)} />
            <Stat label={`${t("dna.hour")} · ${percent(p.hourShare)}`} value={hourLabel(p.hour)} />
            <Stat
              label={`${t("dna.day")} · ${percent(p.dayShare)}`}
              value={p.day === null ? "—" : t(`dna.d${p.day}` as "dna.d0")}
            />
            <Stat label={t("dna.titleLen")} value={t("dna.chars", { n: fmtNumber(p.titleLen, lang) })} />
            <Stat
              label={`${t("dna.genre")} · ${percent(p.genreShare)}`}
              value={genreKey ? t(genreKey) : t("dna.genre.none")}
            />
            <Stat label={t("dna.numberInTitle")} value={percent(p.numberShare)} />
            <Stat label={t("dna.separator")} value={percent(p.sepShare)} />
            <Stat label={t("dna.hook")} value={percent(p.hookShare)} />
          </div>
        )}

        {card.breakouts.length ? (
          <div className="mt-auto space-y-1.5 border-t border-border/60 pt-2.5">
            <p className="text-muted-foreground text-[10px] font-bold">{t("dna.breakouts")}</p>
            {card.breakouts.map((row) => (
              <a
                key={row.id}
                href={`https://www.youtube.com/watch?v=${row.id}`}
                target="_blank"
                rel="noreferrer"
                className="hover:bg-muted/60 flex items-center gap-2 rounded-lg p-1"
              >
                <VideoThumb id={row.id} title={row.title} thumbnail={row.thumbnail} className="w-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-bold" dir="auto">
                    {row.title}
                  </span>
                  <span className="text-muted-foreground block text-[10px] tabular-nums">
                    {fmtCompact(row.views, lang)} · {t("dna.multiple", { x: fmtNumber(row.multiple, lang, row.multiple < 10 ? 1 : 0) })} ·{" "}
                    {t("meta.days", { n: fmtNumber(row.ageDays, lang) })}
                  </span>
                </span>
              </a>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs font-extrabold">{value}</p>
      <p className="text-muted-foreground truncate text-[10px]">{label}</p>
    </div>
  );
}

/** Their winners against his, pattern by pattern, with the numbers that make the gap. */
function Comparison({ them, me }: { them: DnaPatterns; me: DnaPatterns }) {
  const { t, lang } = usePrefs();
  const rows: Array<{ key: string; label: string; theirs: string; yours: string }> = [
    {
      key: "length",
      label: t("dna.length"),
      theirs: t("dna.minutes", { n: fmtNumber(them.medianMinutes, lang) }),
      yours: t("dna.minutes", { n: fmtNumber(me.medianMinutes, lang) }),
    },
    { key: "shorts", label: t("dna.shorts"), theirs: percent(them.shortShare), yours: percent(me.shortShare) },
    { key: "hour", label: t("dna.hour"), theirs: hourLabel(them.hour), yours: hourLabel(me.hour) },
    {
      key: "day",
      label: t("dna.day"),
      theirs: them.day === null ? "—" : t(`dna.d${them.day}` as "dna.d0"),
      yours: me.day === null ? "—" : t(`dna.d${me.day}` as "dna.d0"),
    },
    {
      key: "title",
      label: t("dna.titleLen"),
      theirs: t("dna.chars", { n: fmtNumber(them.titleLen, lang) }),
      yours: t("dna.chars", { n: fmtNumber(me.titleLen, lang) }),
    },
    {
      key: "genre",
      label: t("dna.genre"),
      theirs: them.genre ? t(`dna.g.${them.genre}` as "dna.g.horror") : t("dna.genre.none"),
      yours: me.genre ? t(`dna.g.${me.genre}` as "dna.g.horror") : t("dna.genre.none"),
    },
    { key: "number", label: t("dna.numberInTitle"), theirs: percent(them.numberShare), yours: percent(me.numberShare) },
    { key: "sep", label: t("dna.separator"), theirs: percent(them.sepShare), yours: percent(me.sepShare) },
    { key: "hook", label: t("dna.hook"), theirs: percent(them.hookShare), yours: percent(me.hookShare) },
  ];

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h3 className="text-sm font-extrabold">{t("dna.compare")}</h3>
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1.5 text-xs">
          <span className="text-muted-foreground text-[10px] font-bold" />
          <span className="text-muted-foreground text-end text-[10px] font-bold">{t("dna.them")}</span>
          <span className="text-brand text-end text-[10px] font-bold">{t("dna.me")}</span>
          {rows.map((row) => (
            <div key={row.key} className="col-span-3 grid grid-cols-[1fr_auto_auto] items-baseline gap-x-4 border-t border-border/50 pt-1.5">
              <span className="text-muted-foreground font-semibold">{row.label}</span>
              <span className="text-end font-extrabold tabular-nums">{row.theirs}</span>
              <span className="text-end font-extrabold tabular-nums">{row.yours}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
