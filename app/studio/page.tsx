import { Studio } from "@/components/studio/studio";
import { getStudioState } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ auth?: string; reporting?: string }> }) {
  const sp = await searchParams;
  const state = await getStudioState();
  return <Studio state={state} authError={sp.auth ?? null} reportingFlag={sp.reporting ?? null} />;
}
