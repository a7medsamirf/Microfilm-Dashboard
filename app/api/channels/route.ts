import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCOUNTS_COOKIE, activeChannel, allChannels, unsealVault } from "@/lib/accounts";
import { currentSession, unauthorized } from "@/lib/access";

/** Everything the switcher needs: the accounts, their channels, and the active one. */
export async function GET() {
  // Nothing about his data leaves this route without a session.
  const session = await currentSession();
  if (!session) return unauthorized();
  const jar = await cookies();
  const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
  return NextResponse.json({
    accounts: vault.accounts.map((a) => ({
      email: a.email,
      name: a.name ?? null,
      brand: a.brand ?? false,
      channels: a.channels,
    })),
    channels: allChannels(vault),
    active: activeChannel(vault),
  });
}
