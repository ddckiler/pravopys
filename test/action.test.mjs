import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const run = (files, env = {}) => {
  const cwd = mkdtempSync(join(tmpdir(), "pravopys-action-"));
  for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(cwd, name)), { recursive: true }); writeFileSync(join(cwd, name), text); }
  // Not from cwd: on Windows that would run the planted git.exe of a test below.
  execFileSync("git", ["-C", cwd, "init", "-q"], { cwd: root });
  execFileSync("git", ["-C", cwd, "-c", "core.autocrlf=false", "add", "."], { cwd: root });
  const summary = join(cwd, ".git/summary"), output = join(cwd, ".git/output");
  for (const f of [summary, output]) writeFileSync(f, "");
  const r = spawnSync(process.execPath, [join(root, "action/main.mjs"), root], { cwd, encoding: "utf8", env: { ...process.env, INPUT_FILES: "**/*.md", INPUT_WORDS: "", INPUT_FAIL: "true", GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, ...env } });
  return { status: r.status, errors: r.stdout.split("\n").filter((l) => l.startsWith("::error")), warnings: r.stdout.split("\n").filter((l) => l.startsWith("::warning")), summary: readFileSync(summary, "utf8"), output: readFileSync(output, "utf8") };
};

test("marks the place of a mistake and fails", () => {
  const r = run({ "docs/вступ.md": "# Вступ\n\nЦе обєкт.\n", "code.txt": "обєкт" });
  assert.equal(r.status, 1);
  assert.deepEqual(r.errors, ["::error file=docs/вступ.md,line=3,col=4,endColumn=9,title=Правопис::обєкт → об'єкт"]);
  assert.match(r.summary, /\| docs\/вступ\.md:3 \| обєкт \| об'єкт \|/);
  assert.equal(r.output, "mistakes=1\n");
});

test("skips code in Markdown and keeps the lines right", () => {
  const r = run({ "a.md": "`обєкт` і ``обєкт ` ``\n\n```js\nобєкт\n```\n\n~~~\nобєкт\n~~~\nлагерь\n", "b.md": "текст\n```\nобєкт незакритий" });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /file=a\.md,line=10,col=1,/);
});

test("patterns, own words, and fail: false", () => {
  const files = { "uk/a.txt": "Тасколадом обєкт", "uk/skip.txt": "обєкт", "words.txt": "тасколад*\n" };
  const r = run(files, { INPUT_FILES: "uk/*.txt\n!uk/skip.txt", INPUT_WORDS: "words.txt", INPUT_FAIL: "false" });
  assert.equal(r.status, 0);
  assert.equal(r.errors.length, 1);
});

test("clean files pass; nothing to check is an error", () => {
  assert.equal(run({ "a.md": "Усе гаразд." }).status, 0);
  const r = run({ "a.txt": "обєкт" });
  assert.equal(r.status, 2);
  assert.match(r.errors[0], /no files match/);
});

test("a file name cannot inject a command", { skip: process.platform === "win32" }, () => {
  const r = run({ "a,line=1::x\n::warning::y.md": "обєкт" });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^::error file=a%2Cline=1%3A%3Ax%0A%3A%3Awarning%3A%3Ay\.md,line=1,/);
});

test("a git.exe in the checked repository is not run", () => {
  const r = run({ "git.exe": "not a program", "git.cmd": "exit 1", "a.md": "обєкт" });
  assert.equal(r.status, 1);
  assert.equal(r.errors.length, 1);
});

test("many unclosed fences and backticks do not hang", () => {
  const started = Date.now();
  run({ "a.md": "`".repeat(5000) + " a `".repeat(20000) + "\n" + "```\nx\n".repeat(5001) });
  assert.ok(Date.now() - started < 10_000);
});

test("a borrowed phrase is a warning, not a failure", () => {
  const files = { "a.md": "Слід приймати участь,\nна протязі\nроку.\n" };
  const r = run(files);
  assert.equal(r.status, 0);
  assert.deepEqual(r.warnings, [
    "::warning file=a.md,line=1,col=6,endColumn=21,title=Калька::приймати участь → брати участь",
    "::warning file=a.md,line=2,col=1,endColumn=11,title=Калька::на протязі → протягом, упродовж",
  ]);
  assert.match(r.summary, /кальки: 2/);
  assert.equal(r.output, "mistakes=0\n");
  assert.deepEqual(run(files, { INPUT_PHRASES: "false" }).warnings, []);
});
