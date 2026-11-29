import { DashboardShell } from "@/components/dashboard-shell";
import { SheetNote } from "@/components/sheet-note";
import { getDashboardData } from "@/lib/sheets";
import { getAudience } from "@/lib/audience";
import { SHEET_URL } from "@/lib/config";

export default async function Page() {
  const [data, audience] = await Promise.all([getDashboardData(), getAudience()]);
  return (
    <>
      <SheetNote />
      <DashboardShell data={data} audience={audience} sheetUrl={SHEET_URL} />
    </>
  );
}
