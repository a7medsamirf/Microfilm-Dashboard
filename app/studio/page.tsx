import { Studio } from "@/components/studio/studio";
import { getAuthInfo } from "@/lib/google-auth";
import { getStudioState } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ auth?: string; reporting?: string }> }) {
  const sp = await searchParams;
  const state = await getStudioState();
  // Why the last sign-in was refused (which address Google returned vs. the configured one).
  const info = sp.auth === "owner" ? await getAuthInfo() : null;
  return (
    <Studio
      state={state}
      authError={sp.auth ?? null}
      authDetail={info ? { reason: info.reason, got: info.got ?? null, want: info.want, source: info.source ?? null } : null}
      reportingFlag={sp.reporting ?? null}
    />
  );
}
