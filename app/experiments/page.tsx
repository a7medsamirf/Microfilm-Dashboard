import type { Metadata } from "next";
import { ExperimentsBoard } from "@/components/vidiq/experiments";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سجل التجارب | ميكروفيلم",
  description: "كل اختبار عنوان أو مصغرة على فيديوهاتك: مين كسب، ونسبة الضغط قبل وبعد.",
};

export default function ExperimentsPage() {
  return <ExperimentsBoard />;
}
