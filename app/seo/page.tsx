import { SeoTool } from "@/components/vidiq/seo";
import { getOwnUploads, ytConfigured } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export default async function SeoPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const configured = ytConfigured();
  const uploads = configured ? await getOwnUploads(24) : [];
  return (
    <SeoTool
      configured={configured}
      ownVideos={uploads.map((v) => ({ id: v.id, title: v.title }))}
    />
  );
}
