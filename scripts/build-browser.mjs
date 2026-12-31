// One file for browsers with the engine inside, and the engine's .wasm next to it.
import { cp, readFile, rm } from "node:fs/promises";
import { build } from "esbuild";

const engine = new URL("../node_modules/hunspell-wasm/", import.meta.url);
const out = new URL("../dist/browser/", import.meta.url);

await rm(out, { recursive: true, force: true });
// tsc's own output for this entry: the bundle replaces it.
for (const name of ["browser.js", "browser.d.ts"]) await rm(new URL(`../dist/${name}`, import.meta.url), { force: true });
await build({
  entryPoints: ["src/browser.ts"],
  outfile: "dist/browser/pravopys.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minifySyntax: true,
  legalComments: "none",
  banner: { js: "// Includes hunspell-wasm (https://github.com/rotemdan/hunspell-wasm), used under MPL 1.1, see COPYING.MPL." },
  // The engine's loader has a Node.js branch that a browser never reaches, but bundlers trip over it.
  // With the check spelled out as `false`, esbuild drops the branch.
  plugins: [{
    name: "no-node-branch",
    setup({ onLoad, onResolve }) {
      // Used only by createHunspellFromFiles, which pravopys does not call.
      onResolve({ filter: /^(node:)?fs\/promises$/ }, () => ({ path: "no-files", namespace: "stub" }));
      onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const readFile = undefined;" }));
      onLoad({ filter: /wasm[\\/]hunspell\.js$/ }, async ({ path }) => {
      const source = await readFile(path, "utf8");
      const contents = source.replace(/var ENVIRONMENT_IS_NODE=[^;]*;/, "").replaceAll("ENVIRONMENT_IS_NODE", "false");
      if (contents.length === source.length) throw new Error("hunspell-wasm has changed, update this plugin");
      return { contents };
      });
    },
  }],
});
await cp(new URL("wasm/hunspell.wasm", engine), new URL("hunspell.wasm", out));
await cp(new URL("COPYING.MPL", engine), new URL("COPYING.MPL", out));
