"use client";

import { Award, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SectionHeading } from "@/components/section-heading";
import { usePrefs } from "@/components/prefs";
import { fmtCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Achievement } from "@/lib/vidiq";

const LABEL_KEYS = [
  "subs_100", "subs_500", "subs_1000", "subs_5000", "subs_10000",
  "views28_5k", "views28_25k", "views28_100k",
  "hours_4000", "videos_50", "videos_200", "log_30",
] as const;

type LabelKey = (typeof LABEL_KEYS)[number];

function labelKey(key: string): LabelKey {
  return (LABEL_KEYS as readonly string[]).includes(key) ? (key as LabelKey) : "subs_100";
}

export function AchievementsBoard({ achievements }: { achievements: Achievement[] }) {
  const { lang, t } = usePrefs();
  const done = achievements.filter((a) => a.unlocked).length;
  const sorted = [...achievements].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress - a.progress);

  return (
    <div className="space-y-4">
      <SectionHeading
        icon={Award}
        title={t("ach.title")}
        subtitle={t("ach.subtitle")}
        action={<Badge variant="solid">{t("ach.count", { done, total: achievements.length })}</Badge>}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((ach) => (
          <Card key={ach.key} className={cn(ach.unlocked && "border-success/40 bg-success/5")}>
            <CardContent className="space-y-2.5 p-4">
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "grid size-10 place-items-center rounded-2xl",
                    ach.unlocked ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                  )}
                >
                  {ach.unlocked ? <Award className="size-5" /> : <Lock className="size-4" />}
                </span>
                <Badge variant={ach.unlocked ? "success" : "secondary"}>
                  {ach.unlocked ? t("ach.unlocked") : t("ach.locked")}
                </Badge>
              </div>
              <p className="text-sm font-extrabold leading-snug">{t(`ach.${labelKey(ach.key)}`)}</p>
              <div className="space-y-1">
                <Progress
                  value={ach.progress}
                  indicatorClassName={ach.unlocked ? "bg-success" : undefined}
                />
                <p className="text-muted-foreground text-[10px] font-semibold">
                  {fmtCompact(ach.current, lang)} / {fmtCompact(ach.target, lang)}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
