import { Settings } from "@/components/settings/settings";
import { envVarList, getSettingsState } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const state = await getSettingsState();
  return <Settings state={state} envList={envVarList()} />;
}
