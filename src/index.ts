import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { createPravopys, type LoadOptions, type Pravopys } from "./core.js";

export type { CheckOptions, Issue, LoadOptions, Pravopys } from "./core.js";
export { checkPhrases } from "./phrases.js";

const readDict = async (name: string) =>
  (await promisify(gunzip)(await readFile(new URL(`../dict/${name}.gz`, import.meta.url)))).toString("utf8");

/** Loads the bundled dictionary. Do it once and reuse the result. */
export async function loadPravopys(options?: LoadOptions): Promise<Pravopys> {
  const [aff, dic] = await Promise.all([readDict("uk_UA.aff"), readDict("uk_UA.dic")]);
  return createPravopys(aff, dic, options);
}
