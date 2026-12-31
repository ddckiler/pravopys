// One file for VS Code, with the engine and the dictionary next to it.
import { cp, rm } from "node:fs/promises";
import { build } from "esbuild";

const at = (path) => new URL(path, import.meta.url);
await rm(at("dist"), { recursive: true, force: true });
await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node20",
  external: ["vscode"],
  legalComments: "none",
  define: { "import.meta.url": "__url" },
  banner: { js: '// Includes hunspell-wasm (https://github.com/rotemdan/hunspell-wasm), used under MPL 1.1, see COPYING.MPL.\nconst __url = require("node:url").pathToFileURL(__filename).href;' },
});
const engine = "../node_modules/hunspell-wasm/";
for (const [from, to] of [
  [`${engine}wasm/hunspell.wasm`, "dist/hunspell.wasm"], [`${engine}COPYING.MPL`, "dist/COPYING.MPL"],
  ["../dict", "dist/dict"], ["../LICENSE", "LICENSE"],
]) await cp(at(from), at(to), { recursive: true });
