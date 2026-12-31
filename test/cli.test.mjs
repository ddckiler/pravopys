import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = (args, input = "") => spawnSync(process.execPath, [cli, ...args], { input, encoding: "utf8" });
const dir = mkdtempSync(join(tmpdir(), "pravopys-"));
const file = (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; };

test("prints file, line and column", () => {
  const f = file("a.txt", "Перший рядок\nДругий обєкт\n\n  лагерь\n");
  const r = run([f]);
  assert.equal(r.status, 1);
  const lines = r.stdout.trim().split("\n");
  assert.equal(lines[0], `${f}:2:8  обєкт → об'єкт`);
  assert.ok(lines[1].startsWith(`${f}:4:3  лагерь → `));
});

test("reads stdin, 0 when clean", () => {
  const r = run([], "Усе гаразд.");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("--json, --words and --no-suggestions", () => {
  const w = file("w.txt", "тасколад*\r\n");
  const r = run(["--json", "--no-suggestions", "--words", w], "Тасколадом обєкт");
  assert.deepEqual(JSON.parse(r.stdout), [{ file: "-", line: 1, column: 12, word: "обєкт", suggestions: [] }]);
});

test("--strict", () => {
  assert.equal(run([], "доставка").status, 0);
  assert.equal(run(["--strict"], "доставка").status, 1);
});

test("a missing file is an error, not a clean result", () => {
  const r = run([join(dir, "nope.txt")]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /ENOENT/);
});

test("--help and --version", () => {
  assert.match(run(["--help"]).stdout, /Usage/);
  assert.match(run(["--version"]).stdout, /^\d+\.\d+\.\d+/);
});

test("--phrases", () => {
  assert.equal(run([], "приймати участь").status, 0);
  const r = run(["--phrases"], "обєкт\nслід приймати участь, пятниця");
  assert.match(r.stdout, /^-:1:1 {2}обєкт[^\n]*\n-:2:6 {2}приймати участь → брати участь\n-:2:23 {2}пятниця/);
});
