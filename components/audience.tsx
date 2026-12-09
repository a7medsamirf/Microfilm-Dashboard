"use client";

import { Globe2, Smartphone, UserPlus, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { fmtPercent } from "@/lib/format";
import type { AudienceData } from "@/lib/audience";
import type { Lang, Translate } from "@/lib/i18n";

const EN: Record<string, string> = {
  "مصر": "Egypt", "الجزائر": "Algeria", "العراق": "Iraq", "المغرب": "Morocco", "سوريا": "Syria",
  "ذكور": "Male", "موبايل": "Mobile", "مشاهدين جدد": "New viewers",
};

export function Audience({ audience, lang, t }: { audience: AudienceData; lang: Lang; t: Translate }) {
  const label = (s: string) => (lang === "en" ? EN[s] ?? s : s);
  const by = (k: string) => audience.rows.filter((r) => r.kind === k);
  const countries = by("country");
  const top = countries.reduce((s, r) => s + r.share, 0);
  const ages = by("age");
  const stats = [
    { icon: Users, rows: by("gender") },
    { icon: Smartphone, rows: by("device") },
    { icon: UserPlus, rows: by("viewer") },
  ].flatMap((g) => g.rows.map((r) => ({ ...r, icon: g.icon })));

  if (audience.rows.length === 0) {
    return (
      <Card className="rise">
        <CardContent className="flex items-start gap-2 p-4">
          <Globe2 className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          <p className="text-muted-foreground text-[11px] leading-relaxed">{t("aud.none")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="rise">
        <CardHeader className="pb-1">
          <CardTitle className="flex items-center gap-1.5">
            <Globe2 className="text-brand size-4" />
            {t("aud.countries")}
          </CardTitle>
          <p className="text-muted-foreground text-[11px]">{t("aud.top5", { n: fmtPercent(top, lang) })}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {countries.map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-xs font-semibold">
                <span>{label(r.label)}</span>
                <span className="num" dir="ltr">{fmtPercent(r.share, lang)}</span>
              </div>
              <Progress value={(r.share / (countries[0]?.share || 1)) * 100} className="mt-1 h-1.5" />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="rise" style={{ animationDelay: "80ms" }}>
        <CardHeader className="pb-1">
          <CardTitle className="flex items-center gap-1.5">
            <Users className="text-accent size-4" />
            {t("aud.who")}
          </CardTitle>
          <p className="text-muted-foreground text-[11px]">{t("aud.age")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {ages.map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-xs font-semibold">
                <span className="num" dir="ltr">{r.label}</span>
                <span className="num" dir="ltr">{fmtPercent(r.share, lang)}</span>
              </div>
              <Progress value={r.share * 100} className="mt-1 h-1.5" indicatorClassName="bg-accent" />
            </div>
          ))}
          <div className="border-border/70 grid grid-cols-3 gap-2 border-t pt-3">
            {stats.map((s) => (
              <div key={s.label} className="bg-muted/60 rounded-xl p-2.5 text-center">
                <s.icon className="text-muted-foreground mx-auto size-3.5" />
                <div className="num mt-1 text-base font-extrabold" dir="ltr">{fmtPercent(s.share, lang)}</div>
                <div className="text-muted-foreground text-[10px]">{label(s.label)}</div>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground text-[10px]">
            {t(audience.source === "api" ? "aud.fromApi" : "aud.none")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
