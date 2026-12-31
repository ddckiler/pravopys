// The package in real browsers: served as plain files, the way a CDN does.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import * as browsers from "playwright";

const root = new URL("../", import.meta.url);
const types = { js: "text/javascript", wasm: "application/wasm", gz: "application/gzip" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  // Another origin, as with a CDN.
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (path === "/") return res.setHeader("Content-Type", "text/html").end("<!doctype html><title>pravopys</title>");
  try {
    // "/unpacked" is a server that decompresses .gz files on the way, "/broken" one that lost them.
    const mode = path.split("/")[1];
    if (mode === "broken" && path.endsWith(".gz")) return res.setHeader("Content-Type", "text/html").end("<h1>Not found</h1>");
    const body = await readFile(new URL(path.split("/").slice(2).join("/"), root));
    res.setHeader("Content-Type", types[path.split(".").pop()] ?? "text/plain");
    if (mode === "unpacked" && path.endsWith(".gz")) res.setHeader("Content-Encoding", "gzip");
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const { port } = server.address();

const run = async ({ url, worker }) => {
  const work = async (url) => {
    const { loadPravopys } = await import(url);
    const started = performance.now();
    const uk = await loadPravopys({ words: ["тасколад*"] });
    const ms = Math.round(performance.now() - started);
    return { ms, issues: uk.check("Ми їдемо у пятницю на проект з Тасколадом"), good: uk.isCorrect("п’ятниця") };
  };
  if (!worker) return work(url);
  const code = `(${work})(${JSON.stringify(url)}).then(postMessage, (e) => postMessage({ error: String(e) }))`;
  const w = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })), { type: "module" });
  return new Promise((resolve, reject) => { w.onmessage = (e) => resolve(e.data); w.onerror = (e) => reject(new Error(e.message)); });
};

let failed = false;
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  const browser = await browsers[name].launch();
  try {
    for (const [mode, worker] of [["plain", false], ["unpacked", false], ["plain", true]]) {
      const page = await browser.newPage();
      await page.goto(`http://localhost:${port}/`);
      const result = await page.evaluate(run, { url: `http://127.0.0.1:${port}/${mode}/dist/browser/pravopys.js`, worker });
      assert.deepEqual(result.issues?.map((x) => [x.word, x.index, x.suggestions[0]]), [["пятницю", 11, "п'ятницю"], ["проект", 22, "проєкт"]], JSON.stringify(result));
      assert.equal(result.good, true);
      console.log(`ok ${name} ${mode}${worker ? " in a worker" : ""}: loaded in ${result.ms} ms`);
      await page.close();
    }
    const page = await browser.newPage();
    await page.goto(`http://localhost:${port}/`);
    await assert.rejects(page.evaluate(run, { url: `http://127.0.0.1:${port}/broken/dist/browser/pravopys.js` }), /dictionary files are damaged/);
    console.log(`ok ${name}: a missing dictionary is an error`);
  } catch (error) {
    failed = true;
    console.error(`not ok ${name}:`, error);
  } finally {
    await browser.close();
  }
}
server.close();
process.exitCode = failed ? 1 : 0;
