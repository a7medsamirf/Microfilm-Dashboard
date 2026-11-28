import { DashboardShell } from "@/components/dashboard-shell";
import { getDashboardData } from "@/lib/sheets";
import { getAudience } from "@/lib/audience";
import { SHEET_URL } from "@/lib/config";

export default async function Page() {
  const [data, audience] = await Promise.all([getDashboardData(), getAudience()]);
  return <DashboardShell data={data} audience={audience} sheetUrl={SHEET_URL} />;
}
