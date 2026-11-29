/**
 * Reading a channel id out of YouTube's own HTML.
 *
 * Used when the Data API cannot answer: no key set, quota exhausted, or the API rejecting
 * the call. The public channel page always carries the id in its metadata, so this is the
 * quota-free way to turn @handle into UC... Pure string work, no imports, unit-tested.
 */

const PATTERNS = [
  /"externalId":"(UC[\w-]{20,})"/,
  /"channelId":"(UC[\w-]{20,})"/,
  /channel\/(UC[\w-]{20,})/,
  /itemprop="identifier"\s+content="(UC[\w-]{20,})"/,
  /<meta[^>]+og:url[^>]+content="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{20,})"/,
];

export function channelIdFromHtml(html: string): string | null {
  if (!html) return null;
  for (const pattern of PATTERNS) {
    const match = pattern.exec(html);
    if (match?.[1]) return match[1];
  }
  return null;
}
