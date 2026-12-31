import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPravopys } from "pravopys";

const uk = await loadPravopys();
const words = (text) => uk.check(text, { suggestions: 0 }).map((i) => i.word);

test("a correct text has no issues", () => {
  assert.deepEqual(uk.check("У п'ятницю вранці ми приїхали до Києва, а ввечері читали про фотосинтез."), []);
});

test("an issue has the word, its position and suggestions", () => {
  const text = "Ми їдемо у пятницю";
  assert.deepEqual(uk.check(text)[0].index, 11);
  assert.equal(uk.check(text)[0].word, "пятницю");
  assert.equal(uk.check(text)[0].suggestions[0], "п'ятницю");
});

test("positions stay right after emoji, stress marks and links", () => {
  const text = "😀 За́мок https://example.com/проект і лагерь, потім обєкт";
  const issues = uk.check(text);
  assert.deepEqual(issues.map((i) => i.word), ["лагерь", "обєкт"]);
  for (const i of issues) assert.equal(text.slice(i.index, i.index + i.word.length), i.word);
});

test("follows the 2019 orthography", () => {
  assert.deepEqual(words("проєкт проект"), ["проект"]);
  assert.equal(uk.suggest("проект")[0], "проєкт");
});

test("every apostrophe is accepted, and suggestions keep the author's one", () => {
  for (const a of "'’ʼ‘`´") assert.deepEqual(words(`п${a}ятниця`), [], a);
  assert.ok(uk.suggest("п’ятницья").every((s) => !s.includes("'")));
  assert.ok(uk.suggest("п’ятницья").includes("п’ятниця"));
});

test("stress marks, soft hyphens and decomposed letters are fine", () => {
  assert.deepEqual(words("приві́т пра\u00ADвопис"), []);
  assert.deepEqual(words("Київ і йод".normalize("NFD")), []);
});

test("skips Latin, numbers, addresses, handles and short abbreviations", () => {
  assert.deepEqual(words("Hello Wi-Fi COVID-19 7Б 5-й www.прроба.ua імья@прроба.ua @прроба #прроба ШТРК"), []);
});

test("long words in capitals are checked", () => {
  assert.deepEqual(words("НАШ ПРОЕКТ, КИЇВ"), ["ПРОЕКТ"]);
});

test("only the wrong half of a compound is reported", () => {
  assert.deepEqual(words("IT-компанія чорно-білий"), []);
  const [issue] = uk.check("Наша IT-компанея");
  assert.equal(issue.word, "компанея");
  assert.equal(issue.index, 8);
});

test("finds Latin letters hidden in a Ukrainian word", () => {
  const [issue] = uk.check("cлово"); // Latin «c»
  assert.equal(issue.word, "cлово");
  assert.deepEqual(issue.suggestions, ["слово"]);
  assert.deepEqual(words("SMSка"), []);
});

test("skips shortened words before a full stop", () => {
  assert.deepEqual(words("вул. Хрещатик, ім. Шевченка, проф. Іваненко"), []);
  assert.deepEqual(words("Це обєкт."), ["обєкт"]);
});

test("accepts compound adjectives", () => {
  assert.deepEqual(words("Північно-Східний британо-американський німецько-радянський"), []);
  assert.deepEqual(words("обєктно-орієнтований"), ["обєктно"]);
});

test("typical mistakes get the right word first", () => {
  const pairs = { "сімя": "сім'я", "здоровя": "здоров'я", "объект": "об'єкт", "программа": "програма", "україна": "Україна", "вчитиль": "вчитель", "шо": "що", "этап": "етап", "грунт": "ґрунт" };
  for (const [wrong, right] of Object.entries(pairs)) assert.equal(uk.suggest(wrong)[0], right, wrong);
});

test("quotes around a word are not apostrophes", () => {
  assert.deepEqual(words("'слово' ’слово’ `слово`"), []);
});

test("own words, with any ending when marked with *", async () => {
  const own = await loadPravopys({ words: ["Тасколад*", "брукл’єн"] });
  assert.deepEqual(own.check("Тасколад, тасколадом, БРУКЛ'ЄН"), []);
  assert.equal(own.check("брукл'єном").length, 1);
  own.addWords(["брукл'єном", "", "*"]);
  assert.deepEqual(own.check("брукл'єном"), []);
  assert.equal(own.check("лагерь").length, 1);
  own.dispose();
});

test("the number of suggestions is limited", () => {
  assert.equal(uk.check("сахар", { suggestions: 2 })[0].suggestions.length, 2);
  assert.deepEqual(uk.check("сахар", { suggestions: 0 })[0].suggestions, []);
});

test("empty text and pathological input", () => {
  assert.deepEqual(uk.check(""), []);
  const started = performance.now();
  uk.check("а-".repeat(50_000) + "a@".repeat(20_000) + "б.".repeat(20_000), { suggestions: 0 });
  assert.ok(performance.now() - started < 3000);
});

test("everyday words the dictionary leaves out are accepted in every form", () => {
  const text = `Доставкою зайнявся кур'єр, у папці двадцять папок. На прийомі сказали про строки, а зйомку перенесли.
    Залогінився під новим логіном, лайкнув і задонатив. Картошки й кешью нема. Достовірну інформацію шукають віруючі.
    Прикінцеві та заключні положення. Баги й коміти, багами, комітів. Рендериться швидко, клікайте. Деплоєм займаються девопси.`;
  assert.deepEqual(words(text), []);
  assert.equal(uk.suggest("дотсавка")[0], "доставка");
});

test("common misspellings are still reported", () => {
  const wrong = "скидка кофе скріншот предоплата нагрузка ссилка аккаунт слідуючий протиріччя співпадати доставкка логінь картошька проект обєкт сімя пятниця";
  assert.deepEqual(words(wrong), wrong.split(" "));
});

test("the everyday words are all missing from VESUM, and strict turns them off", async () => {
  const { extraWords } = await import("../dist/extra.js");
  const strict = await loadPravopys({ strict: true });
  const extra = extraWords().split("\n").map((line) => line.split("/")[0]);
  assert.deepEqual(extra.filter((w) => strict.isCorrect(w)), []);
  assert.deepEqual(extra.filter((w) => !uk.isCorrect(w)), []);
  assert.equal(new Set(extra).size, extra.length);
  assert.equal(strict.isCorrect("доставка"), false);
  strict.dispose();
});
