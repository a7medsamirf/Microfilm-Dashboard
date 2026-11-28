import { IdeasBoard } from "@/components/vidiq/ideas";
import { getTrendingNiche, ytConfigured } from "@/lib/youtube";
import { ideasFromTopics, ideasFromTrending, type IdeaCard } from "@/lib/vidiq";
import { getDashboardData } from "@/lib/sheets";

export default async function IdeasPage() {
  const configured = ytConfigured();
  let ideas: IdeaCard[] = [];
  let source: "api" | "sheet" = "sheet";
  if (configured) {
    const trending = await getTrendingNiche();
    ideas = ideasFromTrending(trending);
    source = ideas.length ? "api" : "sheet";
  }
  if (ideas.length === 0) {
    const data = await getDashboardData();
    ideas = ideasFromTopics(data.topics);
    source = "sheet";
  }
  return <IdeasBoard ideas={ideas} source={source} configured={configured} />;
}
