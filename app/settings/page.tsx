import { cookies } from "next/headers";
import { Settings } from "@/components/settings/settings";
import { PAGES_COOKIE, parseHiddenPages } from "@/lib/nav";
import { envVarList, getSettingsState } from "@/lib/settings";
import { currentSession } from "@/lib/access";
import { SignInRequired } from "@/components/signin-required";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  // A screen without a session shows the way in, never his data.
  if (!(await currentSession())) return <SignInRequired />;
  const state = await getSettingsState();
  const jar = await cookies();
  const hiddenPages = parseHiddenPages(jar.get(PAGES_COOKIE)?.value);
  return <Settings state={state} envList={envVarList()} hiddenPages={hiddenPages} />;
}
