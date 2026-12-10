import type { Metadata } from "next";
import { ExperimentsBoard } from "@/components/vidiq/experiments";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سجل التجارب | ميكروفيلم",
  description: "كل اختبار عنوان أو مصغرة على فيديوهاتك: مين كسب، ونسبة الضغط قبل وبعد.",
};

export default async function ExperimentsPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  return <ExperimentsBoard />;
}
