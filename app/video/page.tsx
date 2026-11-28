import type { Metadata } from "next";
import { VideoMetadataTool } from "@/components/vidiq/video-metadata";
import { ytConfigured, ytMocked } from "@/lib/youtube";

export const metadata: Metadata = {
  title: "بيانات الفيديو | ميكروفيلم",
  description: "الصق لينك أي فيديو يوتيوب وشوف كل البيانات المتاحة عنه من YouTube Data API.",
};

export default function VideoMetadataPage() {
  return <VideoMetadataTool configured={ytConfigured()} mocked={ytMocked()} />;
}
