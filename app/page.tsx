import { DashboardShell } from "@/components/dashboard-shell";
import { NewChannel } from "@/components/new-channel";
import { getHomePayload } from "@/lib/home-data";
import { getFirst48 } from "@/lib/first48-server";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const dynamic = "force-dynamic";

export default async function Page() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  // Every block follows the channel picked in the header, and every block is live:
  // numbers from Analytics, topics from the trending search, competitors from his list.
  const home = await getHomePayload();
  // Fresh uploads against his own pace, for the 48-hour strip. Null when it cannot be read.
  const first48 = await getFirst48().catch(() => null);

  if (home.kind === "empty" || !home.data || !home.audience) {
    return <NewChannel channel={home.channel} reason={home.reason ?? "no_data"} />;
  }

  return (
    <DashboardShell
      data={home.data}
      audience={home.audience}
      channel={home.channel}
      first48={first48}
      topics={home.topics}
    />
  );
}
