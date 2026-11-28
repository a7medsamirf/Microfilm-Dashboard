import { cookies } from "next/headers";
import { DashboardShell } from "@/components/dashboard-shell";
import { getDashboardData } from "@/lib/sheets";
import { getAudience } from "@/lib/audience";
import { SHEET_URL } from "@/lib/config";
import type { Lang } from "@/lib/i18n";

export default async function Page() {
  const [data, jar, audience] = await Promise.all([getDashboardData(), cookies(), getAudience()]);
  const lang: Lang = jar.get("lang")?.value === "en" ? "en" : "ar";

  return <DashboardShell data={data} audience={audience} initialLang={lang} sheetUrl={SHEET_URL} />;
}
