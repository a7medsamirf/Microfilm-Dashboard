/**
 * Brand Account (channel identity) sign-in.
 *
 * When the owner picks his channel's identity in Google's account chooser, the id_token
 * carries a Brand Account address (`...@pages.plusgoogle.com`) instead of his Gmail. That
 * address is real but it is not the address in GOOGLE_OWNER_EMAIL, so an email comparison
 * alone can never pass.
 *
 * The gate stays strict: a Brand Account identity is accepted only when the access token
 * it just produced can read the owner's channel itself (`channels.list?mine=true` returns
 * the channel we already know as his, from YOUTUBE_CHANNEL_ID, YOUTUBE_CHANNEL_HANDLE or
 * a previous detection). An unknown channel means no match: nothing is claimed, and the
 * visitor is told to set YOUTUBE_CHANNEL_ID or sign in with the account in the env var.
 */
import { detectOwnChannel, rememberOwnChannel, resolveOwnChannel } from "./own-channel";

export interface BrandCheck {
  ok: boolean;
  /** The channel this token can read, when Google answered. */
  channelId: string | null;
  /** The channel we already consider the owner's, when it is known. */
  expectedId: string | null;
}

export async function brandOwnsChannel(accessToken: string): Promise<BrandCheck> {
  // Ask what this token can read first: even when the answer is "no", the channel id it
  // names is what the owner needs to paste into YOUTUBE_CHANNEL_ID, so never lose it.
  const mine = await detectOwnChannel(accessToken);
  const expected = await resolveOwnChannel();
  if (!mine?.id) return { ok: false, channelId: null, expectedId: expected?.id ?? null };
  if (!expected?.id) return { ok: false, channelId: mine.id, expectedId: null };
  const ok = mine.id === expected.id;
  if (ok) await rememberOwnChannel(mine);
  return { ok, channelId: mine.id, expectedId: expected.id };
}
