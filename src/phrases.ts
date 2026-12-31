import type { Issue } from "./core.js";

/**
 * Word-for-word borrowings whose every word is spelled right: «приймати участь» for «брати участь».
 * Only what style guides agree on. A phrase that is also used correctly («на протязі», in a draught,
 * «в якості» of goods) is matched only where its neighbours leave no doubt, or not at all.
 */
interface Rule {
  pattern: RegExp;
  /** Corrections, best first, or none when this match is fine after all. */
  fix: (match: RegExpMatchArray) => string[];
}

const pairs = (list: string) => new Map(list.trim().split(/\s+/).map((pair) => pair.split(":") as [string, string]));

// Lookarounds instead of \b, which does not know Cyrillic.
const phrase = (source: string) => new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}'’ʼ\-])(?:${source.replaceAll(" ", String.raw`\s+`)})(?![\p{L}\p{M}\p{N}'’ʼ\-])`, "giu");

const TAKE = pairs(`
  приймати:брати приймаю:беру приймаєш:береш приймає:бере приймаємо:беремо приймаєте:берете приймають:беруть
  приймав:брав приймала:брала приймало:брало приймали:брали приймай:бери приймайте:беріть приймаймо:берімо приймаючи:беручи
  прийняти:взяти прийму:візьму приймеш:візьмеш прийме:візьме приймемо:візьмемо приймете:візьмете приймуть:візьмуть
  прийняв:взяв прийняла:взяла прийняло:взяло прийняли:взяли прийми:візьми прийміть:візьміть прийнявши:взявши`);

const APPLY = pairs(`
  приймати:вживати приймаю:вживаю приймаєш:вживаєш приймає:вживає приймаємо:вживаємо приймаєте:вживаєте приймають:вживають
  приймав:вживав приймала:вживала приймало:вживало приймали:вживали приймай:вживай приймайте:вживайте приймаючи:вживаючи
  прийняти:вжити прийму:вживу приймеш:вживеш прийме:вживе приймемо:вживемо приймете:вживете приймуть:вживуть
  прийняв:вжив прийняла:вжила прийняло:вжило прийняли:вжили прийміть:вжийте прийнявши:вживши`);

const CONSIDER = pairs("рахую:вважаю рахуєш:вважаєш рахує:вважає рахуємо:вважаємо рахуєте:вважаєте рахують:вважають");

const ANY = pairs("любий:будь-який любу:будь-яку любому:будь-якому любій:будь-якій");

// «згідно закону» → «згідно із законом»
const ACCORDING = new Map([
  ["закону", "із законом"], ["законодавства", "із законодавством"], ["договору", "з договором"], ["наказу", "з наказом"],
  ["правил", "з правилами"], ["плану", "з планом"], ["графіка", "з графіком"], ["графіку", "з графіком"],
  ["інструкції", "з інструкцією"], ["постанови", "з постановою"], ["статті", "зі статтею"], ["рішення", "з рішенням"],
  ["умов", "з умовами"], ["вимог", "з вимогами"], ["даних", "з даними"], ["розкладу", "з розкладом"],
]);

const ENDING = "(?:ий|а|е|і|ого|ої|ому|ій|у|ою|им|их|ими)";
// Without «старш» and «молодш»: «самі старші класи» can mean «only the senior classes».
const COMPARATIVE = String.raw`кращ|гірш|більш|менш|вищ|нижч|дешевш|дорожч|коротш|довш|ширш|вужч|глибш|легш|важч|тонш|\p{L}{3,}іш`;
const TIME = "секунд|хвилин|годин|доби|діб|дня|днів|ночі|вечора|ранку|тижня|тижнів|місяця|місяців|кварталу|семестру|року|років|століття|століть|життя|літа|зими|осені|весни|часу";
const BEFORE_TIME = String.raw`\p{N}+|всього|усього|цілого|цілої|одного|однієї|двох|трьох|чотирьох|п['’ʼ]яти|десяти|багатьох|кількох|декількох|останніх|останнього|останньої|наступних|наступного|наступної|перших|першого|першої|цього|цієї|минулого|поточного|робочого|довгого|тривалого|короткого`;

const known = (map: Map<string, string>, word: string | undefined) => map.get(word?.toLowerCase() ?? "");
const with_ = (first: string | undefined, rest: string) => (first ? [`${first} ${rest}`] : []);

const RULES: Rule[] = [
  { // «приймати активну участь»
    pattern: phrase(String.raw`(прий\p{L}+) ((?:\p{L}+у )?)участь`),
    fix: ([, verb, how]) => with_(known(TAKE, verb), `${how}участь`),
  },
  { pattern: phrase(String.raw`(прий\p{L}+) до уваги`), fix: ([, verb]) => with_(known(TAKE, verb), "до уваги") },
  { pattern: phrase(String.raw`(прий\p{L}+) (?:міри|заходи)`), fix: ([, verb]) => with_(known(APPLY, verb), "заходів") },
  {
    pattern: phrase(`на протязі(?= (?:(?:${BEFORE_TIME}) ){0,2}(?:${TIME})(?!\\p{L}))`),
    fix: () => ["протягом", "упродовж"],
  },
  { pattern: phrase("по відношенню до"), fix: () => ["щодо", "стосовно"] },
  { pattern: phrase("по крайній мірі"), fix: () => ["принаймні", "щонайменше"] },
  { pattern: phrase("не дивлячись на(?= (?:те|це|всі|усі|все|усе)(?!\\p{L}))"), fix: () => ["незважаючи на", "попри"] },
  { pattern: phrase("дякуючи(?= тому,? що(?!\\p{L}))"), fix: () => ["завдяки"] },
  { pattern: phrase("добро пожалувати"), fix: () => ["ласкаво просимо"] },
  { pattern: phrase("будь-ласка"), fix: () => ["будь ласка"] },
  {
    pattern: phrase(String.raw`(раху\p{L}+)(?=\s*, що(?!\p{L}))`),
    fix: ([, verb]) => [known(CONSIDER, verb)].filter((s) => s !== undefined),
  },
  { // «любий» on its own means «dear»
    pattern: phrase("([ву]) (любий|любу|любому|любій) (час|момент|день|хвилину|годину|випадку|разі|місці|ситуації|точці)"),
    fix: ([, at, any, noun]) => [`${at} ${known(ANY, any)} ${noun}`],
  },
  { // «самий кращий», «самі найкращі»; not «саме кращий» («exactly») or «для нас самих кращий вихід»
    pattern: phrase(`сам(ий|і|ого|ої|ому|их|им|ими|у) (?:най)?((?:${COMPARATIVE})(${ENDING}))`),
    fix: ([, ending, word = "", same]) => (ending?.toLowerCase() === same?.toLowerCase() ? [`най${word.toLowerCase()}`] : []),
  },
  { // «більш кращий», «більш точніший»
    pattern: phrase(`(?:більш|менш) ((?:${COMPARATIVE}|старш|молодш)${ENDING})`),
    fix: ([, word = ""]) => [word.toLowerCase()],
  },
  { // «являється власником»; «являється уві сні» is fine
    pattern: phrase(String.raw`(?:являється|являються)(?= \p{L}{3,}(?:ою|ею|єю|ом|ем|єм|им|ими|ами|ями)(?!\p{L}))`),
    fix: () => ["є"],
  },
  {
    pattern: phrase(`згідно (${[...ACCORDING.keys()].join("|")})`),
    fix: ([, noun]) => with_("згідно", known(ACCORDING, noun) ?? ""),
  },
];

/** Finds word-for-word borrowings («приймати участь»), in order. Needs no dictionary. Here `word` is the whole phrase. */
export function checkPhrases(text: string): Issue[] {
  const issues: Issue[] = [];
  for (const { pattern, fix } of RULES) {
    for (const match of text.matchAll(pattern)) {
      const word = match[0];
      const capital = word[0] !== word[0]?.toLowerCase();
      const suggestions = fix(match).map((s) => (capital ? s.charAt(0).toUpperCase() + s.slice(1) : s));
      if (suggestions.length) issues.push({ word, index: match.index, suggestions });
    }
  }
  return issues.sort((a, b) => a.index - b.index);
}
