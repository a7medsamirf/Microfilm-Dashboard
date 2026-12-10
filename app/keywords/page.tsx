import { KeywordsTool } from "@/components/vidiq/keywords";
import { ytConfigured } from "@/lib/youtube";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export default async function KeywordsPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  return (
    <KeywordsTool
      configured={ytConfigured()}
      suggestions={["ملخص فيلم رعب", "شرح نهاية فيلم", "ملخص فيلم اكشن 2025", "قصة فيلم كاملة", "ملحق فيلم سريع"]}
    />
  );
}
