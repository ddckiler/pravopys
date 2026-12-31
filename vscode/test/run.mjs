// Starts a real VS Code with the extension and a throwaway profile.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runTests } from "@vscode/test-electron";

const dir = mkdtempSync(join(tmpdir(), "pv-"));
writeFileSync(join(dir, "a.md"), "# Проба\n\nМи їдемо у пятницю.\n\n```\nобєкт у коді\n```\n\nСлід приймати участь.\n\nЭто русская строка.\n");
writeFileSync(join(dir, "b.js"), "// обєкт\n");
await runTests({
  // A packed copy can be tested instead of this folder.
  extensionDevelopmentPath: process.env.EXTENSION_PATH ?? join(import.meta.dirname, ".."),
  extensionTestsPath: join(import.meta.dirname, "suite.cjs"),
  launchArgs: [dir, "--user-data-dir", join(dir, "user"), "--disable-extensions", "--disable-workspace-trust"],
});
