import { DashboardShell } from "@/components/dashboard-shell";
import { NewChannel } from "@/components/new-channel";
import { SheetNote } from "@/components/sheet-note";
import { SHEET_URL } from "@/lib/config";
import { getHomePayload } from "@/lib/home-data";
import { getFirst48 } from "@/lib/first48-server";

export const dynamic = "force-dynamic";

export default async function Page() {
  // The home page follows the channel picked in the header: Analytics for that channel,
  // the Sheet only for the Sheet's own channel, and a clean empty state otherwise.
  const home = await getHomePayload();
  // Fresh uploads against his own pace, for the 48-hour strip. Null when it cannot be read.
  const first48 = await getFirst48().catch(() => null);

  if (home.kind === "empty" || !home.data || !home.audience) {
    return <NewChannel channel={home.channel} />;
  }

  return (
    <>
      {home.kind === "sheet" ? <SheetNote /> : null}
      <DashboardShell
        data={home.data}
        audience={home.audience}
        sheetUrl={SHEET_URL}
        kind={home.kind}
        channel={home.channel}
        note={home.note}
        first48={first48}
      />
    </>
  );
}
