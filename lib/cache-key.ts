/**
 * مفتاح كاش مايقدرش يسرب أرقام قناة على قناة تانية.
 *
 * The panels cache a whole answer in memory for a few minutes. They used to key it on the
 * period alone (`actions:28`, `first30:28`, `split:28`), and the reach report cached one
 * answer for the whole process. With more than one channel in the header switcher that
 * meant: switch channel, and the new channel shows the previous channel's numbers until
 * the entry expires. Every other module here goes out of its way to prevent exactly that
 * ("a token that reads a different channel would put another channel's numbers on the
 * page, which is the one thing this page must never do"), so the caches have to agree.
 *
 * An access token belongs to one channel: that is the check `tokenForChannel` makes
 * before it trusts one, and it is the only channel identity every caller already holds.
 * Hashing it gives each channel its own key without threading a channel id through five
 * signatures. The trade-off is one extra miss per token refresh, which is cheaper than a
 * wrong number on the screen.
 */
import { createHash } from "node:crypto";

export function tokenKey(token: string): string {
  return createHash("sha1").update(token).digest("hex").slice(0, 16);
}
