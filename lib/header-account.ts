/**
 * What the header's account menu shows.
 *
 * Read from the cookies only: the channel the switcher points at, the channels every
 * added account can read, and whether a Google session exists. No YouTube call, so the
 * header costs no quota and paints on the first render.
 */
import { cookies } from "next/headers";
import { ACCOUNTS_COOKIE, activeChannel, allChannels, unsealVault } from "@/lib/accounts";
import { getSession } from "@/lib/google-auth";

export interface HeaderAccountChannel {
  id: string;
  title: string;
  handle?: string;
  /** The channel's own YouTube picture (88px), empty when we never read it. */
  thumbnail?: string;
}

export interface HeaderAccount {
  channel: HeaderAccountChannel | null;
  /** Every channel the added accounts can read, for the switch rows. */
  channels: Array<{ id: string; title: string }>;
  signedIn: boolean;
}

const env = (name: string) => (process.env[name] || "").trim();

export async function headerAccount(): Promise<HeaderAccount> {
  let channel: HeaderAccountChannel | null = null;
  let channels: Array<{ id: string; title: string }> = [];
  let signedIn = false;

  try {
    const jar = await cookies();
    const vault = unsealVault(jar.get(ACCOUNTS_COOKIE)?.value);
    const active = activeChannel(vault);
    channels = allChannels(vault).map((c) => ({ id: c.id, title: c.title }));
    if (active) {
      channel = {
        id: active.id,
        title: active.title ?? "",
        handle: active.handle ?? "",
        thumbnail: active.thumbnail ?? "",
      };
    }
  } catch {
    /* a cookie we cannot read is the same as no account */
  }

  // No switcher choice yet, but an id in the environment: name it rather than show nothing.
  if (!channel) {
    const id = env("YOUTUBE_CHANNEL_ID");
    if (id) channel = { id, title: "", handle: env("YOUTUBE_CHANNEL_HANDLE"), thumbnail: "" };
  }

  try {
    signedIn = !!(await getSession());
  } catch {
    signedIn = false;
  }

  return { channel, channels, signedIn };
}
