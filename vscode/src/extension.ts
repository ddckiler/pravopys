import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import * as vscode from "vscode";
import { withoutCode } from "../../action/markdown.mjs";
import { createPravopys, type Pravopys } from "../../src/core.js";
import { checkPhrases } from "../../src/phrases.js";

const SOURCE = "Pravopys";
const DELAY = 400;
/** A bigger file is hardly prose, and checking it on every pause would be felt. */
const MAX_LENGTH = 1_000_000;

const readDict = async (name: string) =>
  (await promisify(gunzip)(await readFile(join(__dirname, "dict", `${name}.gz`)))).toString("utf8");

/** Russian lines would be red from end to end. One wrong «ы» in a Ukrainian line is still a mistake to show. */
const withoutRussian = (text: string) =>
  text.replace(/[^\n]+/g, (line) => (/[ыэъё]/i.test(line) && !/[іїєґ]/i.test(line) ? " ".repeat(line.length) : line));

export function activate(context: vscode.ExtensionContext): void {
  const found = vscode.languages.createDiagnosticCollection("pravopys");
  const log = vscode.window.createOutputChannel(SOURCE);
  const timers = new Map<string, NodeJS.Timeout>();
  /** Files checked by the command although their language is not in the settings. */
  const asked = new Set<string>();
  /** Corrections for phrases: unlike those for words, they are known at once. */
  const phraseFixes = new WeakMap<vscode.Diagnostic, string[]>();
  let speller: Promise<Pravopys> | undefined;

  const settings = (scope?: vscode.Uri) => vscode.workspace.getConfiguration("pravopys", scope);

  // Loaded for the first file that needs it: the dictionary takes about 150 MB of memory.
  const load = () =>
    (speller ??= (async () => {
      const [aff, dic] = await Promise.all([readDict("uk_UA.aff"), readDict("uk_UA.dic")]);
      return createPravopys(aff, dic, { words: words(), strict: settings().get("strict", false) });
    })());

  /** User's and project's words together: VS Code itself would let the project's list replace the user's. */
  const words = () => {
    const all = settings().inspect<string[]>("words");
    return [all?.globalValue, all?.workspaceValue].flatMap((list) => (Array.isArray(list) ? list : [])).filter((w) => typeof w === "string");
  };

  const wanted = (doc: vscode.TextDocument) =>
    !doc.isClosed && doc.uri.scheme !== "output" && doc.uri.scheme !== "git" &&
    (asked.has(doc.uri.toString()) || settings(doc.uri).get<string[]>("languages", []).includes(doc.languageId));

  async function check(doc: vscode.TextDocument): Promise<void> {
    if (!wanted(doc) || doc.getText().length > MAX_LENGTH) return found.delete(doc.uri);
    const uk = await load();
    if (!wanted(doc)) return found.delete(doc.uri);
    const source = doc.getText();
    const text = withoutRussian(doc.languageId === "markdown" ? withoutCode(source) : source);

    const mark = (word: string, index: number, message: string, severity: vscode.DiagnosticSeverity, code: string) => {
      const d = new vscode.Diagnostic(new vscode.Range(doc.positionAt(index), doc.positionAt(index + word.length)), message, severity);
      d.source = SOURCE;
      d.code = code;
      return d;
    };
    // Looking up suggestions is slow, so that waits until someone opens the menu.
    const all = uk.check(text, { suggestions: 0 }).map((i) => mark(i.word, i.index, `«${i.word}»: слова немає в словнику`, vscode.DiagnosticSeverity.Warning, "word"));
    if (settings(doc.uri).get("phrases", true))
      for (const i of checkPhrases(text)) {
        const d = mark(i.word, i.index, `Краще: «${i.suggestions.join("», «")}»`, vscode.DiagnosticSeverity.Information, "phrase");
        phraseFixes.set(d, i.suggestions);
        all.push(d);
      }
    found.set(doc.uri, all);
  }

  const checkSafely = (doc: vscode.TextDocument) =>
    check(doc).catch((error: unknown) => log.appendLine(error instanceof Error ? (error.stack ?? error.message) : String(error)));

  const later = (doc: vscode.TextDocument) => {
    const key = doc.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); void checkSafely(doc); }, DELAY));
  };

  const checkOpen = () => vscode.workspace.textDocuments.forEach((doc) => void checkSafely(doc));

  const fixes: vscode.CodeActionProvider = {
    async provideCodeActions(doc, range, { diagnostics }) {
      const actions: vscode.CodeAction[] = [];
      // The provider also gets marks of other extensions; ours are looked up to have the very same objects.
      const ours = (found.get(doc.uri) ?? []).filter((d) => d.range.intersection(range) && diagnostics.some((x) => x.source === SOURCE));
      for (const d of ours) {
        const word = doc.getText(d.range);
        const suggestions = phraseFixes.get(d) ?? (await load()).suggest(word);
        suggestions.forEach((s, n) => {
          const action = new vscode.CodeAction(s, vscode.CodeActionKind.QuickFix);
          action.edit = new vscode.WorkspaceEdit();
          action.edit.replace(doc.uri, d.range, s);
          action.diagnostics = [d];
          action.isPreferred = n === 0;
          actions.push(action);
        });
        if (d.code !== "word") continue;
        const targets = [["Додати в мій словник", vscode.ConfigurationTarget.Global]] as [string, vscode.ConfigurationTarget][];
        if (vscode.workspace.workspaceFolders?.length) targets.push(["Додати в словник проєкту", vscode.ConfigurationTarget.Workspace]);
        for (const [title, target] of targets) {
          const action = new vscode.CodeAction(`${title}: «${word}»`, vscode.CodeActionKind.QuickFix);
          action.command = { command: "pravopys.addWord", title, arguments: [word, target] };
          action.diagnostics = [d];
          actions.push(action);
        }
      }
      return actions;
    },
  };

  context.subscriptions.push(
    found,
    log,
    { dispose: () => { timers.forEach(clearTimeout); void speller?.then((uk) => uk.dispose(), () => {}); } },
    vscode.languages.registerCodeActionsProvider("*", fixes, { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
    vscode.commands.registerCommand("pravopys.check", async () => {
      const doc = vscode.window.activeTextEditor?.document;
      if (!doc) return;
      asked.add(doc.uri.toString());
      await checkSafely(doc);
      const count = found.get(doc.uri)?.length ?? 0;
      vscode.window.setStatusBarMessage(count ? `Pravopys: знайдено ${count}` : "Pravopys: помилок немає", 4000);
    }),
    vscode.commands.registerCommand("pravopys.addWord", async (word: string, target: vscode.ConfigurationTarget) => {
      const all = settings().inspect<string[]>("words");
      const list = (target === vscode.ConfigurationTarget.Global ? all?.globalValue : all?.workspaceValue) ?? [];
      if (!list.includes(word)) await settings().update("words", [...list, word].sort((a, b) => a.localeCompare(b, "uk")), target);
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => void checkSafely(doc)),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => { if (contentChanges.length && wanted(document)) later(document); }),
    vscode.workspace.onDidCloseTextDocument(({ uri }) => {
      const key = uri.toString();
      clearTimeout(timers.get(key));
      timers.delete(key);
      asked.delete(key);
      found.delete(uri);
    }),
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (!change.affectsConfiguration("pravopys")) return;
      if (change.affectsConfiguration("pravopys.words") || change.affectsConfiguration("pravopys.strict")) {
        const old = speller;
        speller = undefined;
        // After the checks that already hold it: they finish in the same turn they get it.
        void old?.then((uk) => setTimeout(() => uk.dispose(), 60_000), () => {});
      }
      checkOpen();
    }),
  );
  checkOpen();
}
