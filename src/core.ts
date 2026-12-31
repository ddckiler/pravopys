import { createHunspellFromStrings, type Hunspell } from "hunspell-wasm";
import { extraWords } from "./extra.js";

export interface Issue {
  /** The word exactly as it is written in the text. */
  word: string;
  /** Position in the text, in UTF-16 units, so `text.slice(index, index + word.length) === word`. */
  index: number;
  /** Likely corrections, best first. May be empty. */
  suggestions: string[];
}

export interface LoadOptions {
  /** Words to accept besides the dictionary. Case does not matter. `"тасколад*"` accepts any ending. */
  words?: Iterable<string>;
  /** Only what the VESUM dictionary has, without the everyday words pravopys adds («доставка», «логін»). */
  strict?: boolean;
}

export interface CheckOptions {
  /** How many suggestions to look up per word, 5 by default. 0 is much faster. */
  suggestions?: number;
}

// Longer runs of letters are not words, and looking them up is slow.
const MAX_WORD = 100;

const APOSTROPHES = /['’ʼ‘`´]/g;
const HYPHENS = /[-‐‑]/;
// Addresses, handles and hashtags are not prose.
const NOT_PROSE = /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}.-]+|[@#][\p{L}\p{N}_]+/giu;
const LETTER = String.raw`[\p{L}\p{M}\p{N}\u00AD]`;
const TOKEN = new RegExp(`${LETTER}+(?:['’ʼ‘\`´\\-‐‑]${LETTER}+)*`, "gu");
const PART = /[^-‐‑]+/g;

const LATIN = /\p{Script=Latin}/u;
const CYRILLIC = /\p{Script=Cyrillic}/u;
// Latin letters that look the same as Ukrainian ones.
const LOOKALIKES: Record<string, string> = {
  a: "а", c: "с", e: "е", i: "і", o: "о", p: "р", x: "х", y: "у", ï: "ї",
  A: "А", B: "В", C: "С", E: "Е", H: "Н", I: "І", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Ï: "Ї",
};

// Mistakes people really make, tried before the dictionary's own guesses.
const TYPICAL: [wrong: string, right: string][] = [
  ["е", "є"], ["є", "е"], ["и", "і"], ["і", "и"], ["і", "ї"], ["г", "ґ"], ["ґ", "г"],
  ["и", "е"], ["е", "и"], ["ш", "щ"], ["ъе", "'є"],
  ["ы", "и"], ["э", "е"], ["ё", "йо"], ["ё", "ьо"], ["ъ", "'"], ["ъ", ""], ["ь", "'"], ["ь", ""],
  ["", "'"], ["", "ь"],
];

/** One spelling for the dictionary: no stress marks or soft hyphens, one kind of apostrophe and hyphen. */
const clean = (word: string) =>
  word.replace(/[\u0301\u00AD]/g, "").normalize("NFC").replace(APOSTROPHES, "'").replace(/[‐‑]/g, "-");

const toCyrillic = (word: string) => [...word].map((ch) => LOOKALIKES[ch] ?? ch).join("");

const isAbbreviation = (word: string) => word.length <= 5 && word === word.toUpperCase();

// «вул.», «ім.», «проф.»: up to four letters with a consonant before the full stop.
const isShortened = (word: string, next: string | undefined) => next === "." && /^\p{L}{1,3}[бвгґджзйклмнпрстфхцчшщ]$/iu.test(word);

const capitalized = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export class Pravopys {
  #engine: Hunspell;
  #words = new Set<string>();
  #prefixes = new Set<string>();
  #cache = new Map<string, string[]>();

  /** Use `loadPravopys()` instead. */
  constructor(engine: Hunspell, words: Iterable<string> = []) {
    this.#engine = engine;
    this.addWords(words);
  }

  /** Finds misspelled words in a text, in order. */
  check(text: string, { suggestions = 5 }: CheckOptions = {}): Issue[] {
    const issues: Issue[] = [];
    const prose = text.replace(NOT_PROSE, (found) => " ".repeat(found.length));
    for (const { 0: token, index } of prose.matchAll(TOKEN)) {
      if (token.length > MAX_WORD || this.isCorrect(token)) continue;
      // In «IT-компанея» only the second half is wrong.
      for (const { 0: word, index: offset } of token.matchAll(PART)) {
        const end = index + offset + word.length;
        if (this.isCorrect(word) || isShortened(clean(word), text[end])) continue;
        if (text[end] === "-" && this.#isLinkedHalf(clean(word))) continue;
        issues.push({ word, index: index + offset, suggestions: this.suggest(word, suggestions) });
      }
    }
    return issues;
  }

  /** True for words the dictionary knows, and for what is not checked: Latin script, numbers, short abbreviations. */
  isCorrect(word: string): boolean {
    const w = clean(word);
    if (w.length < 2 || /\p{N}/u.test(w) || !CYRILLIC.test(w)) return true;
    if (this.#isKnown(w)) return true;
    const parts = w.split("-");
    if (parts.length > 1) return parts.every((part) => this.isCorrect(part));
    if (LATIN.test(w)) return CYRILLIC.test(w) && LATIN.test(toCyrillic(w));
    return isAbbreviation(w);
  }

  /** Likely corrections for a word, best first. */
  suggest(word: string, limit = 5): string[] {
    if (limit <= 0) return [];
    const w = clean(word);
    let found = this.#cache.get(w);
    if (!found) {
      const fixed = toCyrillic(w);
      found = fixed !== w && this.#isKnown(fixed)
        ? [fixed]
        : [...new Set([...this.#typicalFixes(fixed), ...this.#engine.getSpellingSuggestions(fixed)])];
      this.#cache.set(w, found);
    }
    // Keep the apostrophe the author uses.
    const apostrophe = word.match(APOSTROPHES)?.[0] ?? "'";
    return found.slice(0, limit).map((s) => s.replaceAll("'", apostrophe));
  }

  /** Accepts more words, in the same format as the `words` option. */
  addWords(words: Iterable<string>): void {
    for (const word of words) {
      const w = clean(word.trim()).toLowerCase();
      if (w.endsWith("*")) {
        if (w.length > 1) this.#prefixes.add(w.slice(0, -1));
      } else if (w) this.#words.add(w);
    }
  }

  /** Frees the dictionary's memory. The object cannot be used afterwards. */
  dispose(): void {
    this.#engine.dispose();
    this.#cache.clear();
  }

  #typicalFixes(w: string): string[] {
    const fixes: string[] = [];
    for (const [wrong, right] of TYPICAL) {
      for (let at = wrong ? 0 : 1; at < w.length; at++) {
        if (!w.startsWith(wrong, at)) continue;
        const fix = w.slice(0, at) + right + w.slice(at + wrong.length);
        if (this.#isKnown(fix)) fixes.push(fix);
      }
    }
    // «программа», «україна»
    const others = [w.replace(/(\p{L})\1/u, "$1"), capitalized(w)].filter((fix) => fix !== w && this.#isKnown(fix));
    return [...fixes, ...others];
  }

  #isKnown(w: string): boolean {
    const lower = w.toLowerCase();
    if (this.#words.has(lower)) return true;
    for (const prefix of this.#prefixes) if (lower.startsWith(prefix)) return true;
    if (LATIN.test(w)) return false;
    // The dictionary has «північно-східний» but not «Північно-Східний».
    return this.#engine.testSpelling(w) || (w.includes("-") && this.#engine.testSpelling(lower));
  }

  /** First half of a compound adjective: «британо-» from «британський», «німецько-» from «німецький». */
  #isLinkedHalf(w: string): boolean {
    if (!w.endsWith("о")) return false;
    const stem = w.slice(0, -1).toLowerCase();
    return ["ий", "ій", "ський"].some((ending) => this.#isKnown(stem + ending));
  }
}

export async function createPravopys(aff: string, dic: string, { words, strict }: LoadOptions = {}): Promise<Pravopys> {
  // An error page served in place of a file must not turn into an empty dictionary.
  if (!aff.startsWith("SET") || !/^\d/.test(dic)) throw new Error("pravopys: the dictionary files are damaged or were not found");
  return new Pravopys(await createHunspellFromStrings(aff, strict ? dic : `${dic.trimEnd()}\n${extraWords()}\n`), words);
}
