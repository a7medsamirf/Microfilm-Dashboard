import type { Metadata } from "next";
import { VideoDetail } from "@/components/vidiq/video-detail";
import { getOneVideoState, toVideoStatsDays } from "@/lib/video-table";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "إحصائيات فيديو | ميكروفيلم",
};

/** One video's own numbers. Reached by tapping a video on the outliers page. */
export default async function VideoStatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const { id } = await params;
  const sp = await searchParams;
  const days = toVideoStatsDays(sp.days);
  const state = await getOneVideoState(days, id);
  return <VideoDetail state={state} />;
}
