import { cookies } from "next/headers";
import { Settings } from "@/components/settings/settings";
import { PAGES_COOKIE, parseHiddenPages } from "@/lib/nav";
import { envVarList, getSettingsState } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const state = await getSettingsState();
  const jar = await cookies();
  const hiddenPages = parseHiddenPages(jar.get(PAGES_COOKIE)?.value);
  return <Settings state={state} envList={envVarList()} hiddenPages={hiddenPages} />;
}
