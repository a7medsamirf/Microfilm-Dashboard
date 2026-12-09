"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/components/prefs";
import { filmKeys } from "@/lib/archive";

const addTexts = {
  ar: {
    add: "أضف لخط الإنتاج",
    added: "في خط الإنتاج",
    failed: "مش راضي يضيف، جرّب تاني",
  },
  en: {
    add: "Add to pipeline",
    added: "In the pipeline",
    failed: "Could not add it, try again",
  },
} as const;

function titleCase(value: string): string {
  return value
    .split(" ")
    .map((word) => (word.length > 2 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/**
 * Sends the keyword he is looking at into the pipeline as a card, carrying its demand
 * score. The card is named after the film when the query contains a Latin film name, and
 * after the query itself when it does not.
 */
export function AddToPipeline({ query, demand }: { query: string; demand: number | null }) {
  const { lang } = usePrefs();
  const text = addTexts[lang];
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");

  const film = (() => {
    const keys = filmKeys(query);
    if (keys.length === 0) return query.trim();
    return titleCase(keys.sort((a, b) => b.length - a.length)[0]);
  })();

  const add = async () => {
    if (state === "busy" || state === "done") return;
    setState("busy");
    try {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", card: { film, demand, keyword: query } }),
      });
      setState(res.ok ? "done" : "failed");
    } catch {
      setState("failed");
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-[11px]"
        onClick={() => void add()}
        disabled={state === "busy" || state === "done"}
      >
        {state === "done" ? <Check className="text-success size-3" /> : <Plus className="size-3" />}
        {state === "done" ? text.added : text.add}
      </Button>
      {state === "failed" ? <span className="text-danger text-[10px] font-bold">{text.failed}</span> : null}
    </span>
  );
}
