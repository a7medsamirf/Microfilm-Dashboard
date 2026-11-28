import { KeywordsTool } from "@/components/vidiq/keywords";
import { ytConfigured } from "@/lib/youtube";

export default async function KeywordsPage() {
  return (
    <KeywordsTool
      configured={ytConfigured()}
      suggestions={["ملخص فيلم رعب", "شرح نهاية فيلم", "ملخص فيلم اكشن 2025", "قصة فيلم كاملة", "ملحق فيلم سريع"]}
    />
  );
}
