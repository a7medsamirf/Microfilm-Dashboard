"use client";

import { BarChart3, Info, PlayCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import type { HomeChannel, HomeEmptyReason } from "@/lib/home-data";

/**
 * Nothing to show for this channel. It says why: a missing Google session is not the
 * same thing as a channel with no numbers yet, and neither borrows another channel's
 * data.
 */
export function NewChannel({
  channel,
  reason = "no_data",
}: {
  channel: HomeChannel | null;
  reason?: HomeEmptyReason;
}) {
  const { t } = usePrefs();
  const needsSignIn = reason === "no_token" || reason === "no_channel";
  const name = channel?.title || channel?.id || "";
  return (
    <div className="space-y-4">
      <Card className="border-brand/25 bg-brand/5">
        <CardContent className="space-y-3 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <span className="bg-brand/10 text-brand grid size-9 place-items-center rounded-xl">
              <BarChart3 className="size-4" />
            </span>
            {t(needsSignIn ? "new.title.login" : "new.title")}
          </div>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {t(needsSignIn ? "new.body.login" : "new.body")}
            {name ? (
              <span className="text-foreground font-semibold" dir="auto">
                {" "}
                ({name})
              </span>
            ) : null}
          </p>
          <ol className="text-muted-foreground list-decimal space-y-1.5 ps-5 text-[11px] leading-relaxed">
            <li>{t("new.step1")}</li>
            <li>{t("new.step2")}</li>
            <li>{t("new.step3")}</li>
          </ol>
          <p className="text-muted-foreground flex items-start gap-1.5 text-[11px]">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t("new.note")}
          </p>
          <a
            href="https://studio.youtube.com"
            target="_blank"
            rel="noreferrer"
            className="text-brand inline-flex items-center gap-1.5 text-[11px] font-semibold hover:underline"
          >
            <PlayCircle className="size-3.5" />
            {t("new.open")}
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
