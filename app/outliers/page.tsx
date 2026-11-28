import { OutliersBoard, type SheetOutlier } from "@/components/vidiq/outliers";
import { findOutliers } from "@/lib/vidiq";
import { getOwnUploads, getTrendingNiche, ytConfigured } from "@/lib/youtube";
import { getDashboardData } from "@/lib/sheets";

export default async function OutliersPage() {
  const configured = ytConfigured();

  if (configured) {
    const [uploads, trending] = await Promise.all([getOwnUploads(40), getTrendingNiche()]);
    const own = findOutliers(uploads);
    const nicheVideos = trending.flatMap((b) => b.videos);
    const niche = findOutliers(nicheVideos);
    return (
      <OutliersBoard
        configured
        own={{ rows: own.rows, medianViews: own.medianViews }}
        nicheRows={niche.rows.filter((r) => !uploads.some((u) => u.id === r.video.id)).slice(0, 6)}
        sheetRows={null}
      />
    );
  }

  const data = await getDashboardData();
  const views = data.videos.map((v) => v.views).filter((n): n is number => n !== null && n > 0);
  const median = views.length ? views.sort((a, b) => a - b)[Math.floor(views.length / 2)] : 0;
  const sheetRows: SheetOutlier[] = data.videos
    .filter((v) => v.views !== null)
    .map((v) => ({
      title: v.title,
      views: v.views ?? 0,
      kind: v.kind,
      multiple: median ? Math.round(((v.views ?? 0) / median) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.multiple - a.multiple);
  return <OutliersBoard configured={false} own={null} nicheRows={[]} sheetRows={{ rows: sheetRows, median }} />;
}
