import { SeoTool } from "@/components/vidiq/seo";
import { getOwnUploads, ytConfigured } from "@/lib/youtube";

export default async function SeoPage() {
  const configured = ytConfigured();
  const uploads = configured ? await getOwnUploads(24) : [];
  return (
    <SeoTool
      configured={configured}
      ownVideos={uploads.map((v) => ({ id: v.id, title: v.title }))}
    />
  );
}
