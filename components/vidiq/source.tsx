"use client";

import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";

/**
 * The line every page carries: which source answered, or that nothing did.
 * It is the same muted strip the ideas and keyword pages use.
 */
export function SourceNote({ text }: { text: string }) {
  return (
    <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-[11px] leading-relaxed">{text}</p>
  );
}

/**
 * What a page says when YouTube failed. It names Google's own reason and offers one
 * button that asks the server again, so a stale list is never shown in its place.
 */
export function ApiErrorCard({
  code,
  message,
  reason,
  resetsAt,
}: {
  code: string;
  message?: string;
  reason?: string;
  resetsAt?: string | null;
}) {
  const { t, lang } = usePrefs();
  const router = useRouter();
  const cause =
    code === "quota"
      ? t("kw.err.quota")
      : code === "key"
        ? t("kw.err.key")
        : code === "disabled"
          ? t("kw.err.disabled")
          : code === "forbidden"
            ? t("kw.err.forbidden")
            : code === "network"
              ? t("kw.err.network")
              : code === "budget"
                ? t("kw.err.budget", { n: 80 })
                : t("kw.err.http");
  const resetText = resetsAt
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(resetsAt))
    : null;

  return (
    <Card className="border-red-500/30 bg-red-500/5">
      <CardContent className="space-y-2 p-4 text-sm">
        <p className="flex items-center gap-2 font-extrabold">
          <AlertTriangle className="size-4 text-red-500" /> {t("ins.errorTitle")}
        </p>
        <p className="text-xs leading-relaxed">{cause}</p>
        {code === "quota" && resetText ? <p className="text-xs font-semibold">{t("kw.errReset", { t: resetText })}</p> : null}
        {message || reason ? (
          <p className="text-muted-foreground font-mono text-[11px] break-words" dir="ltr">
            {reason ? `${reason} · ` : ""}
            {message ?? ""}
          </p>
        ) : null}
        <Button size="sm" variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="size-3.5" /> {t("ins.retry")}
        </Button>
      </CardContent>
    </Card>
  );
}
