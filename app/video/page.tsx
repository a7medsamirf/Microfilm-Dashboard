import type { Metadata } from "next";
import { VideoMetadataTool } from "@/components/vidiq/video-metadata";
import { ytConfigured, ytMocked } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const metadata: Metadata = {
  title: "بيانات الفيديو | ميكروفيلم",
  description: "الصق لينك أي فيديو يوتيوب وشوف كل البيانات المتاحة عنه من YouTube Data API.",
};

export default async function VideoMetadataPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  return <VideoMetadataTool configured={ytConfigured()} mocked={ytMocked()} />;
}
