/**
 * Which language a search is in, and which language each result is in.
 *
 * The keyword page used to decide for him: every result whose title was not Arabic was
 * thrown away before any number was computed, so an English query ("The Gorge 2025
 * recap") came back as a wall of Arabic recaps plus a line saying nineteen results had
 * been "removed". He asked for the opposite: the search he typed decides the language.
 *
 * Nothing here filters anything. It only says what the query is written in and what each
 * result is written in, so the screen can show the results that match his search and keep
 * the rest one click away instead of deleting them.
 *
 * Pure functions, no React and no Node built-ins: the route, the screen and the export
 * file all read the same answer.
 */

/** What the query is written in. "none" is a query with no letters at all ("2025"). */
export type QueryLang = "ar" | "latin" | "none";

/** What a result's title is written in. "other" is a script neither Arabic nor Latin. */
export type ResultScript = "ar" | "latin" | "other";

const ARABIC_CHARS = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_CHARS = /[A-Za-z]/g;

/** How many letters of each script a piece of text carries. */
export function scriptCount(text: string): { arabic: number; latin: number } {
  return {
    arabic: (text.match(ARABIC_CHARS) ?? []).length,
    latin: (text.match(LATIN_CHARS) ?? []).length,
  };
}

/**
 * The language he typed in.
 *
 * An Arabic query with a Latin film name in it ("ملخص فيلم The Gorge") is still an Arabic
 * search: the Arabic words around the name are what frame it. Arabic wins as soon as the
 * query holds one Arabic word, whatever the Latin name after it is made of.
 */
export function queryLang(query: string): QueryLang {
  const { arabic, latin } = scriptCount(query);
  if (arabic === 0 && latin === 0) return "none";
  /* One Arabic word is enough. Counting letters let a film's Latin name outvote the Arabic
     words around it: "ملخص فيلم Furiosa: A Mad Max Saga" carries eight Arabic letters and
     nineteen Latin ones, so the query was read as English and the Arabic results were
     pushed into a side block. The words he typed decide the language, not the length of
     the title he pasted after them. */
  if (arabicWords(query) > 0) return "ar";
  return "latin";
}

/** How many words of the query carry at least two Arabic letters. */
export function arabicWords(query: string): number {
  return (query ?? "")
    .split(/\s+/)
    .filter((word) => (word.match(ARABIC_CHARS) ?? []).length >= 2).length;
}

/**
 * The language a result is written in, from its title.
 *
 * A title counts as Arabic when it carries Arabic letters and not twice as many Latin
 * ones, so "ملخص فيلم The Gorge | النهاية" is Arabic and "The Gorge 2025 recap" is not.
 * A title with too few letters of either script (numbers, emoji, Japanese) is "other":
 * it belongs to neither list rather than being forced into one.
 */
export function resultScript(title: string): ResultScript {
  const { arabic, latin } = scriptCount(title ?? "");
  if (arabic >= 3 && arabic * 2 >= latin) return "ar";
  if (latin >= 3) return "latin";
  return "other";
}

/** Does this result belong to the language he searched in? A query with no letters matches everything. */
export function inQueryLang(lang: QueryLang, script: ResultScript): boolean {
  if (lang === "none") return true;
  return lang === script;
}

/** How many results of each script a set holds, for the line the screen shows. */
export function scriptTally(scripts: ResultScript[]): { ar: number; latin: number; other: number } {
  const tally = { ar: 0, latin: 0, other: 0 };
  for (const script of scripts) tally[script] += 1;
  return tally;
}
