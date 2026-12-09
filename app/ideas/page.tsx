import { IdeasBoard } from "@/components/vidiq/ideas";
import { getTrendingNiche, ytConfigured } from "@/lib/youtube";
import { ideasFromTrending, type IdeaCard } from "@/lib/vidiq";

/**
 * The ideas page runs on the trending search only. There is no stored list behind it:
 * when YouTube cannot answer, the page shows the setup card and says it has nothing.
 */
export default async function IdeasPage() {
  const configured = ytConfigured();
  const trending = configured ? await getTrendingNiche() : [];
  const ideas: IdeaCard[] = configured ? ideasFromTrending(trending) : [];
  const source: "api" | "empty" | "none" = ideas.length ? "api" : configured ? "empty" : "none";
  return <IdeasBoard ideas={ideas} source={source} configured={configured} />;
}
