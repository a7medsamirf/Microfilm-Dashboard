"use client";

import { Competitors } from "@/components/competitors";
import { usePrefs } from "@/components/prefs";
import type { DashboardData } from "@/lib/parse";

/** The sheet-based competitors table, wrapped so the page stays a server component. */
export function SheetCompetitors({ data }: { data: DashboardData }) {
  const { lang, t } = usePrefs();
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-extrabold">{t("compl.sheet")}</h2>
      <Competitors data={data} lang={lang} t={t} />
    </section>
  );
}
