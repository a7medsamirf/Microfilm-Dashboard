/**
 * What a film lookup is looking for, and where a result says it.
 *
 * Two things kept a film's videos out of the answer:
 *
 *   1. A result only counted when the film's Latin name sat in its title. Arabic channels
 *      name the film in Arabic ("ملخص فيلم ريدنت ايفل"), or leave the name to the
 *      description and the tags, so a title-only test loses them.
 *   2. The lookup ran one Latin query, so Arabic-spelled titles were never asked for.
 *
 * This module fixes both without touching the network: it plans the queries a lookup runs
 * (his own query first, then the film's Arabic spellings) and decides which results name
 * the film, checking the title, then the description, then the tags.
 *
 * Pure functions only, so the route, the screen and the checks run the same code.
 */

import { filmKeys } from "./archive";
import { normArabic } from "./vidiq";

/** The field of a result that carried the film's name, in the order they are checked. */
export type FilmField = "title" | "description" | "tags";

/** The parts of a result a film name can sit in. */
export interface FilmText {
  title: string;
  description?: string;
  tags?: string[];
}

/** Arabic words that describe an upload rather than name a film. */
export const GENERIC_AR = new Set([
  "ملخص",
  "ملخصات",
  "فيلم",
  "افلام",
  "أفلام",
  "شرح",
  "نهاية",
  "قصة",
  "كامل",
  "كاملة",
  "بالعربي",
  "مترجم",
  "جديد",
  "الجديد",
  "من",
  "عن",
  "في",
  "على",
  "كل",
  "احسن",
  "أحسن",
]);

/** A letter only Arabic writes. */
const ARABIC = /[\u0600-\u06FF\u0750-\u077F]/;

/* ------------------------------------------------------------------ words */

/** A run of Latin script, which in these titles is the film's name. */
const LATIN_RUN = /[A-Za-z][A-Za-z0-9'’.:&!?-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9'’.:&!?-]*)*/g;

/** Arabic diacritics and letter shapes folded away, so two spellings compare equal. */
function fold(value: string): string {
  return normArabic(value);
}

/** A field as comparable words. */
function words(value: string): string[] {
  return fold(value).split(" ").filter(Boolean);
}

/**
 * The same word without its definite article: a title writes "الشر المقيم" and a name
 * list writes "شر المقيم", and they are the same film.
 */
function bare(word: string): string {
  return word.length > 3 && word.startsWith("ال") ? word.slice(2) : word;
}

/** Does `name` sit inside `field` as a whole run of words? */
function hasRun(field: string[], name: string[]): boolean {
  if (name.length === 0 || name.length > field.length) return false;
  const target = name.map(bare);
  for (let start = 0; start <= field.length - name.length; start++) {
    let ok = true;
    for (let offset = 0; offset < target.length; offset++) {
      if (bare(field[start + offset]) !== target[offset]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/* ------------------------------------------------------- Arabic spellings */

const AR_CONSONANT: Record<string, string> = {
  b: "ب",
  c: "ك",
  d: "د",
  f: "ف",
  g: "ج",
  h: "ه",
  j: "ج",
  k: "ك",
  l: "ل",
  m: "م",
  n: "ن",
  p: "ب",
  q: "ك",
  r: "ر",
  s: "س",
  t: "ت",
  v: "ف",
  w: "و",
  x: "كس",
  z: "ز",
};

/** Latin letter groups that stand for one Arabic sound, longest first. */
const AR_DIGRAPHS: Array<[string, string]> = [
  ["tion", "شن"],
  ["sion", "جن"],
  ["ture", "تشر"],
  ["igh", "اي"],
  ["ph", "ف"],
  ["ck", "ك"],
  ["qu", "كو"],
  ["sh", "ش"],
  ["ch", "تش"],
  ["th", "ث"],
  ["ee", "ي"],
  ["ea", "ي"],
  ["oo", "و"],
  ["ou", "او"],
  ["ai", "اي"],
  ["ay", "اي"],
  ["oa", "و"],
  ["ie", "ي"],
  ["ue", "و"],
  ["yu", "يو"],
];

const AR_VOWEL: Record<string, string> = { a: "ا", e: "ي", i: "ي", o: "و", u: "و", y: "ي" };
const AR_VOWEL_START: Record<string, string> = { a: "ا", e: "اي", i: "اي", o: "او", u: "ا", y: "ي" };
const IS_VOWEL = /^[aeiouy]$/;

/**
 * One Latin word as Arabic letters: "resident" -> ريزيدنت, "conjuring" -> كونجورينج.
 *
 * A spelling, not a translation: Arabic YouTube writes a film's name the way it sounds,
 * and this is the sound the Latin spelling carries. Vowels are kept where the spelling
 * needs them and dropped where Arabic writes nothing ("ri-ZY-dnt").
 */
export function transliterateWord(word: string): string {
  let text = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!text) return "";
  // A word Arabic writes as one sound: "the" is ذا, not ثي.
  if (text === "the") return "ذا";
  if (text === "and") return "اند";
  // A final e is silent but lengthens the vowel before it: "smile" is سمايل, "substance"
  // is سبستانس. Both are handled before the letters are read one by one.
  const magic = text.match(/([aeiou])([bcdfgklmnprstvz])e$/);
  if (magic) {
    const long: Record<string, string> = { a: "ay", e: "ee", i: "ay", o: "oo", u: "yu" };
    text = text.slice(0, -3) + (long[magic[1]] ?? magic[1]) + magic[2];
  } else if (/ce$/.test(text) || /se$/.test(text)) {
    // "substance" ends in the س sound, not in a ك.
    text = text.slice(0, -2) + "s";
  } else if (text.length > 3 && text.endsWith("e") && !IS_VOWEL.test(text[text.length - 2])) {
    text = text.slice(0, -1);
  }
  const out: string[] = [];
  let vowels = 0;
  for (let i = 0; i < text.length; i++) {
    const rest = text.slice(i);
    const digraph = AR_DIGRAPHS.find(([latin]) => rest.startsWith(latin));
    if (digraph) {
      out.push(digraph[1]);
      if (IS_VOWEL.test(digraph[0][0])) vowels++;
      i += digraph[0].length - 1;
      continue;
    }
    const ch = text[i];
    if (ch === "c") {
      out.push(/[eiy]/.test(text[i + 1] ?? "") ? "س" : "ك");
      continue;
    }
    if (ch === "s") {
      // s between two vowels is the ز sound: "resident" -> ريزيدنت.
      const before = text[i - 1] ?? "";
      const after = text[i + 1] ?? "";
      out.push(IS_VOWEL.test(before) && IS_VOWEL.test(after) ? "ز" : "س");
      continue;
    }
    const consonant = AR_CONSONANT[ch];
    if (consonant) {
      out.push(consonant);
      continue;
    }
    if (!IS_VOWEL.test(ch)) continue;
    // "evil" is ايفل, not ايفيل: a vowel right after the opening sound is not written again.
    const opening = vowels === 1 && out.length === 2;
    if (opening) continue;
    if (vowels >= 2) continue;
    out.push(vowels === 0 && i === 0 ? (AR_VOWEL_START[ch] ?? "") : (AR_VOWEL[ch] ?? ""));
    vowels++;
  }
  // Doubled letters are one sound: "annabelle" is انابل, not اننابل.
  return out.join("").replace(/(.)\1+/g, "$1");
}

/** A Latin film name as Arabic letters, one word at a time. */
const SKIP_WORDS = new Set(["a", "an", "of", "in", "on", "at", "to", "for", "part"]);

export function transliterate(latin: string): string {
  return latin
    .split(/\s+/)
    .filter((word) => word && !SKIP_WORDS.has(word.toLowerCase()))
    .map(transliterateWord)
    .filter(Boolean)
    .join(" ")
    .trim();
}

/**
 * The Arabic spellings worth asking YouTube for.
 *
 * The first is the transliteration. The second swaps س/ز, which is the one letter Arabic
 * channels disagree about ("ريزيدنت" / "ريسيدنت"). The third drops the ي that some titles
 * leave out ("ريزدنت"). Two is what the lookup asks for by default: each search costs 100
 * of the 10,000 daily quota units.
 */
export function arabicFilmNames(latin: string, limit = 2): string[] {
  const primary = transliterate(latin);
  if (!primary) return [];
  const out = [primary];
  const swapped = primary.replace(/[سز]/g, (letter) => (letter === "س" ? "ز" : "س"));
  if (swapped !== primary) out.push(swapped);
  const clipped = primary.replace(/^(\S)ي/, "$1");
  if (clipped !== primary && clipped !== swapped) out.push(clipped);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of out) {
    const key = fold(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique.slice(0, limit);
}

/* ------------------------------------------------------------------ plan */

export interface FilmQueryPlan {
  /** What he typed. */
  query: string;
  /** What YouTube is asked, in order. The first one is always his own query. */
  queries: string[];
  /** Every spelling a result may match on: Latin names, then Arabic ones. */
  names: string[];
  /** The film's Latin name as it appears in the query, when it has one. */
  latin: string[];
  /** The film's Arabic spellings the lookup accepted, including any from the query itself. */
  arabic: string[];
}

/**
 * The film's Arabic names inside a query: each run of Arabic words that names a film
 * rather than describing the upload, kept together as one name. A year is not a name.
 */
function arabicNamesOf(query: string): string[] {
  const names: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length) names.push(run.join(" "));
    run = [];
  };
  for (const token of fold(query).split(" ")) {
    if (!token) continue;
    const usable =
      token.length >= 3 && ARABIC.test(token) && !GENERIC_AR.has(token) && !/^\d+$/.test(token);
    if (usable) run.push(token);
    else flush();
  }
  flush();
  return names;
}

/** The query with the Latin film name swapped for its Arabic spelling, year kept. */
function withArabicName(query: string, run: string, name: string): string {
  const parts = run.split(/\s+/);
  const tail: string[] = [];
  while (parts.length > 1 && /^\d/.test(parts[parts.length - 1])) tail.unshift(parts.pop() as string);
  const replacement = [name, ...tail].join(" ");
  return query.replace(run, replacement).replace(/\s+/g, " ").trim();
}

/**
 * The queries a film lookup runs and the names it accepts.
 *
 * His query goes first, unchanged. When it carries a Latin film name, the Arabic
 * spellings of that name are swapped into the same sentence ("ملخص فيلم Resident Evil
 * 2026" -> "ملخص فيلم ريزيدنت ايفل 2026"), so the recap framing that made the search
 * useful stays in place. A query already written in Arabic needs no second search: it is
 * the Arabic name.
 */
export function filmQueryPlan(query: string, maxQueries = 3): FilmQueryPlan {
  const latin = filmKeys(query);
  const fromQuery = arabicNamesOf(query);
  const fromLatin = latin.length > 0 ? arabicFilmNames(latin.join(" "), Math.max(0, maxQueries - 1)) : [];
  const arabic = [...fromQuery, ...fromLatin];

  const queries = [query];
  if (latin.length > 0) {
    const run = (query.match(LATIN_RUN) ?? []).find((part) => filmKeys(part).length > 0);
    for (const name of fromLatin) {
      if (queries.length >= maxQueries) break;
      const clean = withArabicName(query, run ?? latin.join(" "), name);
      if (clean && !queries.some((q) => fold(q) === fold(clean))) queries.push(clean);
    }
  }

  const names: string[] = [];
  const seen = new Set<string>();
  for (const name of [...latin, ...arabic]) {
    const key = fold(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return { query, queries, names, latin, arabic };
}

/* ---------------------------------------------------------------- matching */

/**
 * An Arabic spelling reduced to the sounds it carries, so two ways of writing the same
 * foreign name compare equal: ي and و are vowels here, and س/ز, ت/ط and ك/ق are the same
 * sound. "ريزيدنت ايفل", "ريدنت ايفل" and "ريسيدنت ايفل" all reduce to the same letters.
 */
function skeleton(word: string): string {
  return fold(word)
    .replace(/[يىو]/g, "")
    .replace(/[زصث]/g, "س")
    .replace(/ط/g, "ت")
    .replace(/ق/g, "ك")
    .replace(/[ضذ]/g, "د")
    .replace(/غ/g, "ج")
    .replace(/خ/g, "ه")
    .replace(/[أإآا]/g, "")
    .replace(/\s+/g, "");
}

/** Levenshtein distance, stopping as soon as it is past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

/**
 * Is this word run the name? An exact run wins. A name long enough to be a film title is
 * also allowed one letter of difference, which is what separates the spellings Arabic
 * channels use for the same foreign name.
 */
function sameName(field: string[], name: string[]): boolean {
  if (hasRun(field, name)) return true;
  const target = skeleton(name.join(" "));
  if (!target) return false;
  const slack = target.length >= 5 ? 1 : 0;
  for (let size = Math.max(1, name.length - 1); size <= name.length + 1; size++) {
    for (let start = 0; start + size <= field.length; start++) {
      const candidate = skeleton(field.slice(start, start + size).join(" "));
      if (!candidate) continue;
      if (candidate === target) return true;
      if (slack && Math.abs(candidate.length - target.length) <= slack && distance(candidate, target, slack) <= slack) {
        return true;
      }
    }
  }
  return false;
}

/** Latin names also match when a title or a hashtag runs the words together. */
function sameLatin(field: string[], name: string[]): boolean {
  if (hasRun(field, name)) return true;
  const target = name.join("");
  if (target.length < 5) return false;
  return field.join("").includes(target);
}

/**
 * Which field of this result names the film, or null when none does.
 *
 * The title is checked first, then the description, then the tags: a result that carries
 * the name in its title is the strongest answer, and the count the screen shows is split
 * that way.
 */
export function matchFilm(text: FilmText, names: string[]): FilmField | null {
  const fields: Array<[FilmField, string[]]> = [
    ["title", words(text.title)],
    ["description", words(text.description ?? "")],
    ["tags", words((text.tags ?? []).join(" "))],
  ];
  const arabic = names.map(words).filter((name) => name.length > 0 && ARABIC.test(name.join(" ")));
  const latin = names.map(words).filter((name) => name.length > 0 && !ARABIC.test(name.join(" ")));
  if (arabic.length === 0 && latin.length === 0) return null;
  for (const [field, value] of fields) {
    if (value.length === 0) continue;
    if (latin.some((name) => sameLatin(value, name))) return field;
    if (arabic.some((name) => sameName(value, name))) return field;
  }
  return null;
}
