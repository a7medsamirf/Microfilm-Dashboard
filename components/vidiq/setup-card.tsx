"use client";

import { KeyRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";

/** Arabic-first setup instructions shown when YOUTUBE_API_KEY is missing. */
export function SetupCard() {
  const { t } = usePrefs();
  const steps = ["setup.step1", "setup.step2", "setup.step3", "setup.step4", "setup.step5"] as const;
  return (
    <Card className="border-brand/30 bg-brand/5">
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-2.5">
          <span className="bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-xl">
            <KeyRound className="size-4" />
          </span>
          <h3 className="text-sm font-extrabold sm:text-base">{t("setup.title")}</h3>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">{t("setup.body")}</p>
        <ol className="space-y-1.5 text-xs leading-relaxed">
          {steps.map((key, i) => (
            <li key={key} className="flex gap-2">
              <span className="bg-brand/12 text-brand grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold">
                {i + 1}
              </span>
              <span>{t(key)}</span>
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground border-t border-border/60 pt-2 text-[11px] leading-relaxed">
          {t("setup.quota")}
        </p>
      </CardContent>
    </Card>
  );
}
