import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPhrases, loadPravopys } from "pravopys";

/** Every phrase replaced with its first suggestion. */
const fixed = (text) => checkPhrases(text).reverse().reduce((s, i) => s.slice(0, i.index) + i.suggestions[0] + s.slice(i.index + i.word.length), text);

const CASES = [
  ["Ми приймаємо участь у конкурсі", "Ми беремо участь у конкурсі"],
  ["Приймали активну участь", "Брали активну участь"],
  ["слід прийняти до уваги", "слід взяти до уваги"],
  ["Треба прийняти міри", "Треба вжити заходів"],
  ["на протязі року", "протягом року"],
  ["На протязі останніх двох тижнів", "Протягом останніх двох тижнів"],
  ["на протязі 5 днів", "протягом 5 днів"],
  ["ставлення по відношенню до клієнтів", "ставлення щодо клієнтів"],
  ["по крайній мірі двоє", "принаймні двоє"],
  ["Не дивлячись на те, що дощ", "Незважаючи на те, що дощ"],
  ["дякуючи тому, що встигли", "завдяки тому, що встигли"],
  ["Добро пожалувати!", "Ласкаво просимо!"],
  ["Зачекайте, будь-ласка.", "Зачекайте, будь ласка."],
  ["Я рахую, що так", "Я вважаю, що так"],
  ["у любий час і в любому випадку", "у будь-який час і в будь-якому випадку"],
  ["самий кращий і самі дешевші", "найкращий і найдешевші"],
  ["більш точніший розрахунок", "точніший розрахунок"],
  ["Він являється власником", "Він є власником"],
  ["Згідно закону України, згідно статті 5", "Згідно із законом України, згідно зі статтею 5"],
  ["приймати\nучасть", "брати участь"],
];

test("borrowed phrases get the right words in the same form", () => {
  for (const [wrong, right] of CASES) assert.equal(fixed(wrong), right);
});

test("positions point at the phrase", () => {
  const text = "😀 Хто приймає участь, той, будь-ласка, встаньте";
  for (const i of checkPhrases(text)) assert.equal(text.slice(i.index, i.index + i.word.length), i.word);
  assert.deepEqual(checkPhrases(text).map((i) => i.word), ["приймає участь", "будь-ласка"]);
});

test("the same words used correctly are left alone", () => {
  for (const text of [
    "Брати участь, прийняти рішення, приймати замовлення й гостей.", "Не сиди на протязі, застудишся. На протязі холодно.",
    "Любий друже, у любу мою хату.", "Він сам кращий майстер. Саме кращий варіант і обрали.", "Самий лише дощ.", "Для нас самих кращий вихід.", "Самі старші класи.",
    "Більш зручний спосіб, більш інші, менш важливий.", "Привид являється вночі. Йому являється уві сні мати.",
    "Згідно з договором, згідно із законом.", "Йшов, не дивлячись на мене.", "Він рахує гроші. Касир рахує, скільки лишилось.",
    "Говорив, дякуючи тому чоловікові.", "Впевнені в якості товару.", "Будь ласка.", "На рахунок у банку.",
  ]) assert.deepEqual(checkPhrases(text), [], text);
});

test("suggestions have no misspelled words", async () => {
  const uk = await loadPravopys();
  for (const [wrong] of CASES) for (const i of checkPhrases(wrong)) assert.deepEqual(uk.check(i.suggestions.join(" ")), []);
});

test("long text without phrases is fast", () => {
  const started = performance.now();
  checkPhrases("прийняв у ".repeat(50_000) + "на протязі ".repeat(20_000) + " ".repeat(50_000) + "самий ".repeat(50_000) + "а".repeat(100_000));
  assert.ok(performance.now() - started < 3000, `${performance.now() - started} ms`);
});
