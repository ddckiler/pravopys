#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { text as readAll } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { checkPhrases, loadPravopys } from "./index.js";

const HELP = `Usage: pravopys [options] <file...>
       pravopys [options] < text.txt

Checks Ukrainian spelling in text files, offline.

Options:
  --words <file>     accept the words from this file, one per line ("слово*" accepts any ending)
  --strict           only the VESUM dictionary, without the everyday words pravopys adds
  --phrases          also find borrowed phrases («приймати участь» → «брати участь»)
  --no-suggestions   only list the words, faster
  --json             print JSON
  -v, --version
  -h, --help

Exit code: 0 no mistakes, 1 mistakes found, 2 something went wrong.
`;

async function main(): Promise<number> {
  const { values, positionals: files } = parseArgs({
    allowPositionals: true,
    options: {
      words: { type: "string", multiple: true },
      strict: { type: "boolean" },
      phrases: { type: "boolean" },
      "no-suggestions": { type: "boolean" },
      json: { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.version) {
    const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    console.log(version);
    return 0;
  }
  if (values.help || (!files.length && process.stdin.isTTY)) {
    process.stdout.write(HELP);
    return values.help ? 0 : 2;
  }

  const lists = await Promise.all((values.words ?? []).map((file) => readFile(file, "utf8")));
  const inputs = await Promise.all(
    (files.length ? files : ["-"]).map(async (file) => ({ file, text: file === "-" ? await readAll(process.stdin) : await readFile(file, "utf8") })),
  );
  const speller = await loadPravopys({ words: lists.flatMap((list) => list.split(/\r?\n/)), strict: values.strict });

  const found = inputs.flatMap(({ file, text }) => {
    let line = 1;
    let lineStart = 0;
    const issues = speller.check(text, { suggestions: values["no-suggestions"] ? 0 : 5 });
    if (values.phrases) issues.push(...checkPhrases(text).map((i) => (values["no-suggestions"] ? { ...i, suggestions: [] } : i)));
    return issues.sort((a, b) => a.index - b.index).map(({ word, index, suggestions }) => {
      for (let next; (next = text.indexOf("\n", lineStart)) !== -1 && next < index; lineStart = next + 1) line++;
      return { file, line, column: index - lineStart + 1, word, suggestions };
    });
  });

  if (values.json) console.log(JSON.stringify(found, null, 2));
  else for (const i of found) console.log(`${i.file}:${i.line}:${i.column}  ${i.word}${i.suggestions.length ? ` → ${i.suggestions.join(", ")}` : ""}`);
  return found.length ? 1 : 0;
}

main().then(
  (code) => { process.exitCode = code; },
  (error: unknown) => {
    console.error(`pravopys: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
