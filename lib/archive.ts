/**
 * Does he already have this film?
 *
 * His titles carry the film's Latin name inside an Arabic sentence ("ملخص فيلم The
 * Substance | شرح النهاية الصادمة"), and his tags sometimes carry it too. So the film
 * name is pulled out of every upload once, and a search result is matched against that
 * index by the same extraction. Nothing here guesses from the Arabic words: a result
 * whose title has no Latin film name is reported as new, because there is nothing to
 * compare.
 *
 * Pure functions only, so the same code runs on the server and in the browser.
 */

export interface ArchiveVideo {
  id: string;
  title: string;
  views: number;
  publishedAt: string;
  /** Normalised Latin film names found in the title and tags. */
  films: string[];
}

export interface Archive {
  builtAt: string;
  channelId: string | null;
  videos: ArchiveVideo[];
  /** Uploads whose title and tags carried no Latin film name. */
  untitled: number;
  /** False when YouTube did not answer: the badges must say "unknown", not "new". */
  ok: boolean;
  source: "youtube" | "mock";
}

export interface ArchiveHit {
  video: ArchiveVideo;
  /** The film name that matched, as his upload spells it. */
  film: string;
  /** True when both sides spelled the name identically, false when one sits inside the other. */
  exact: boolean;
}

/**
 * A run of Latin script, which in these titles is the film name. Stops at the Arabic
 * words around it, at a pipe, at a comma and at a hashtag.
 */
const LATIN_RUN = /[A-Za-z][A-Za-z0-9'’.:&!?-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9'’.:&!?-]*)*/g;

/**
 * Words that describe the upload rather than name the film. "the", "of" and "in" stay,
 * because they are part of real titles (The End, The Wild Robot, In a Violent Nature).
 */
const GENERIC = new Set([
  "movie",
  "movies",
  "film",
  "films",
  "trailer",
  "teaser",
  "official",
  "full",
  "recap",
  "shorts",
  "short",
  "part",
  "episode",
  "ep",
  "hd",
  "4k",
  "1080p",
  "720p",
  "review",
  "explained",
  "clip",
  "clips",
  "scene",
  "scenes",
  "series",
  "season",
  "vol",
  "video",
  "watch",
  "vs",
]);

const YEAR = /^(19|20)\d{2}$/;

function cleanToken(token: string): string {
  return token.replace(/^[.'’&!?-]+|[.'’&!?-]+$/g, "");
}

/**
 * Every film name a title (or a tag) names. A single short word is dropped unless it is
 * at least four letters long, because "it", "us" and "up" match half of YouTube.
 */
export function filmKeys(title: string, tags: string[] = []): string[] {
  const found = new Set<string>();
  for (const text of [title, ...tags]) {
    if (!text) continue;
    for (const run of text.match(LATIN_RUN) ?? []) {
      const tokens = run
        .toLowerCase()
        .replace(/[’']/g, "")
        .split(/[^a-z0-9]+/)
        .map(cleanToken)
        .filter((t) => t.length > 0 && !GENERIC.has(t) && !YEAR.test(t));
      if (tokens.length === 0) continue;
      if (tokens.length === 1 && tokens[0].length < 4) continue;
      found.add(tokens.join(" "));
    }
  }
  return [...found];
}

/** Film name -> the uploads that carry it. Built once per archive. */
export function buildArchiveIndex(videos: ArchiveVideo[]): Map<string, ArchiveVideo[]> {
  const index = new Map<string, ArchiveVideo[]>();
  for (const video of videos) {
    for (const film of video.films) {
      const list = index.get(film);
      if (list) list.push(video);
      else index.set(film, [video]);
    }
  }
  return index;
}

const words = (key: string) => key.split(" ");

/**
 * The upload that covered this result, or null. An identical film name wins; otherwise
 * one name has to sit inside the other ("Substance" inside "The Substance"), which is
 * how a search result and his own title usually differ. The most-viewed upload wins a tie
 * so the badge points at the version that worked.
 */
export function findCover(
  index: Map<string, ArchiveVideo[]>,
  title: string,
  tags: string[] = [],
): ArchiveHit | null {
  const keys = filmKeys(title, tags);
  if (keys.length === 0) return null;
  let best: ArchiveHit | null = null;
  const consider = (hit: ArchiveHit) => {
    if (!best) return void (best = hit);
    const better = hit.exact === best.exact ? hit.video.views > best.video.views : hit.exact;
    if (better) best = hit;
  };

  for (const key of keys) {
    const exact = index.get(key);
    if (exact) {
      for (const video of exact) consider({ video, film: key, exact: true });
      continue;
    }
    const parts = words(key);
    for (const [other, videos] of index) {
      const otherParts = words(other);
      const keyInside = parts.every((t) => otherParts.includes(t));
      const otherInside = otherParts.every((t) => parts.includes(t));
      if (!keyInside && !otherInside) continue;
      const smaller = parts.length <= otherParts.length ? parts : otherParts;
      if (smaller.length === 1 && smaller[0].length < 4) continue;
      for (const video of videos) consider({ video, film: other, exact: false });
    }
  }
  return best;
}

/** How much of the archive the badges can actually speak for. */
export function archiveCoverage(archive: Archive): { named: number; total: number; untitled: number } {
  const total = archive.videos.length;
  return { named: total - archive.untitled, total, untitled: archive.untitled };
}
