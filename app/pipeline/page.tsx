import type { Metadata } from "next";
import { PipelineBoard } from "@/components/vidiq/pipeline";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "خط الإنتاج | ميكروفيلم",
  description: "كل فكرة فيلم كارت واحد بيتحرك من فكرة لسكريبت لصوت لمونتاج لمرفوع.",
};

export default function PipelinePage() {
  return <PipelineBoard />;
}
