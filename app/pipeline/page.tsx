import type { Metadata } from "next";
import { PipelineBoard } from "@/components/vidiq/pipeline";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "خط الإنتاج | ميكروفيلم",
  description: "كل فكرة فيلم كارت واحد بيتحرك من فكرة لسكريبت لصوت لمونتاج لمرفوع.",
};

export default async function PipelinePage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  return <PipelineBoard />;
}
