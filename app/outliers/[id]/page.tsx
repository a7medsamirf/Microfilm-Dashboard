import type { Metadata } from "next";
import { VideoDetail } from "@/components/vidiq/video-detail";
import { getOneVideoState, toVideoStatsDays } from "@/lib/video-table";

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
  const { id } = await params;
  const sp = await searchParams;
  const days = toVideoStatsDays(sp.days);
  const state = await getOneVideoState(days, id);
  return <VideoDetail state={state} />;
}
