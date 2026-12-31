// The GitHub Action: checks the files git knows about, prints annotations and a summary.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { withoutCode } from "./markdown.mjs";

const SUGGESTIONS = 3;
/** Looking up suggestions takes 20-100 ms a word, so a file in another language must not stall the job. */
const MAX_LOOKUPS = 100;
const MAX_ROWS = 500;

const data = (s) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const property = (s) => data(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
const cell = (s) => s.replace(/[|`<>\r\n]/g, " ");
async function main() {
  const { INPUT_FILES = "", INPUT_WORDS = "", INPUT_PHRASES = "true", INPUT_FAIL = "true", GITHUB_STEP_SUMMARY, GITHUB_OUTPUT } = process.env;
  const { checkPhrases, loadPravopys } = await import(pathToFileURL(join(resolve(process.argv[2]), "dist/index.js")).href);

  const patterns = INPUT_FILES.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!patterns.length) throw new Error('"files" is empty');
  // Started from our own folder: Windows looks for git.exe in the current one first, and that holds the code under review.
  const listed = execFileSync("git", ["-C", process.cwd(), "ls-files", "-sz", "--", ...patterns.map((p) => (p.startsWith("!") ? `:(exclude,glob)${p.slice(1)}` : `:(glob)${p}`))], { cwd: import.meta.dirname, encoding: "utf8", maxBuffer: 1e9 });
  // "100644 <hash> 0\t<path>": regular files only, no links and submodules.
  const files = listed.split("\0").filter((s) => s.startsWith("100")).map((s) => s.slice(s.indexOf("\t") + 1));
  if (!files.length) throw new Error(`no files match ${patterns.join(", ")}`);

  const words = INPUT_WORDS.trim() ? readFileSync(INPUT_WORDS.trim(), "utf8").split(/\r?\n/) : [];
  const speller = await loadPravopys({ words });
  const suggested = new Map();
  const suggest = (word) => {
    if (!suggested.has(word) && suggested.size < MAX_LOOKUPS) suggested.set(word, speller.suggest(word, SUGGESTIONS));
    return suggested.get(word) ?? [];
  };

  const rows = [];
  let count = 0;
  let phrases = 0;
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const text = /\.(md|mdx|markdown)$/i.test(file) ? withoutCode(source) : source;
    let line = 1;
    let start = 0;
    const issues = speller.check(text, { suggestions: 0 });
    if (INPUT_PHRASES.trim() !== "false") issues.push(...checkPhrases(text).map((i) => ({ ...i, phrase: true })));
    for (const { word, index, suggestions, phrase } of issues.sort((a, b) => a.index - b.index)) {
      for (let next; (next = text.indexOf("\n", start)) !== -1 && next < index; start = next + 1) line++;
      if (phrase) phrases++;
      else count++;
      const fixes = (phrase ? suggestions : suggest(word)).join(", ");
      // A phrase may go on to the next line, where an end column means nothing.
      const end = word.includes("\n") ? "" : `,endColumn=${index - start + 1 + word.length}`;
      console.log(`::${phrase ? "warning" : "error"} file=${property(file)},line=${line},col=${index - start + 1}${end},title=${phrase ? "Калька" : "Правопис"}::${data(word + (fixes && ` → ${fixes}`))}`);
      if (rows.length < MAX_ROWS) rows.push(`| ${cell(file)}:${line} | ${cell(word)} | ${cell(fixes)} |`);
    }
  }

  console.log(`Files checked: ${files.length}, mistakes: ${count}, phrases: ${phrases}`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `mistakes=${count}\n`);
  if (GITHUB_STEP_SUMMARY)
    appendFileSync(GITHUB_STEP_SUMMARY, count + phrases
      ? `### Правопис: ${count}${phrases ? `, кальки: ${phrases}` : ""}\n\n| Де | Слово | Підказки |\n| --- | --- | --- |\n${rows.join("\n")}\n${count + phrases > rows.length ? `\n… +${count + phrases - rows.length}\n` : ""}`
      : `### Правопис: помилок немає\n`);
  return count && INPUT_FAIL.trim() !== "false" ? 1 : 0;
}

main().then((code) => { process.exitCode = code; }, (error) => {
  console.log(`::error title=pravopys::${data(error instanceof Error ? error.message : String(error))}`);
  process.exitCode = 2;
});
