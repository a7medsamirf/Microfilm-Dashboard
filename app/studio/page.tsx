import { Studio } from "@/components/studio/studio";
import { getAuthInfo } from "@/lib/google-auth";
import { getStudioState } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ auth?: string; reporting?: string }> }) {
  const sp = await searchParams;
  const state = await getStudioState();
  // Why the last sign-in was refused (which address Google returned vs. the configured one).
  // Both refusals carry a note: "owner" (wrong address) and "brand" (Brand Account that
  // cannot read the owner channel, where the note carries the channel id to set in Vercel).
  const info = sp.auth === "owner" || sp.auth === "brand" ? await getAuthInfo() : null;
  return (
    <Studio
      state={state}
      authError={sp.auth ?? null}
      authDetail={
        info
          ? {
              reason: info.reason,
              got: info.got ?? null,
              want: info.want,
              source: info.source ?? null,
              channelId: info.channelId ?? null,
            }
          : null
      }
      reportingFlag={sp.reporting ?? null}
    />
  );
}
