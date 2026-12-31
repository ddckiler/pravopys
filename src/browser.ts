import { createPravopys, type LoadOptions, type Pravopys } from "./core.js";

export type { CheckOptions, Issue, LoadOptions, Pravopys } from "./core.js";
export { checkPhrases } from "./phrases.js";

// Written out in full: bundlers look for exactly this pattern to copy the files. Paths are from dist/browser/.
const AFF = new URL("../../dict/uk_UA.aff.gz", import.meta.url);
const DIC = new URL("../../dict/uk_UA.dic.gz", import.meta.url);

async function readDict(url: URL): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`pravopys: could not load ${url} (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Some servers unpack .gz files on the way.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

/** Downloads the dictionary, about 1.6 MB. Do it once and reuse the result. */
export async function loadPravopys(options?: LoadOptions): Promise<Pravopys> {
  const [aff, dic] = await Promise.all([readDict(AFF), readDict(DIC)]);
  return createPravopys(aff, dic, options);
}
