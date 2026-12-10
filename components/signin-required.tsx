"use client";

import { Info, LockKeyhole, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";

/**
 * What every screen shows when there is no session.
 *
 * No numbers, no channel name, no stored cards: the dashboard reads one account's data,
 * so a visitor without a session gets the way in and nothing else.
 */
export function SignInRequired() {
  const { t } = usePrefs();
  return (
    <Card className="border-brand/25 bg-brand/5">
      <CardContent className="space-y-3 p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-extrabold">
          <span className="bg-brand/10 text-brand grid size-9 place-items-center rounded-xl">
            <LockKeyhole className="size-4" />
          </span>
          {t("gate.title")}
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">{t("gate.body")}</p>
        <a href="/api/google/login">
          <Button size="sm" variant="outline">
            <LogIn /> {t("acct.signIn")}
          </Button>
        </a>
        <p className="text-muted-foreground flex items-start gap-1.5 text-[11px]">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          {t("gate.note")}
        </p>
      </CardContent>
    </Card>
  );
}
