const assert = require("node:assert/strict");
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const vscode = require("vscode");

async function until(what, get) {
  for (let i = 0; i < 150; i++) {
    const value = await get();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timed out: ${what}`);
}

async function checks() {
  const folder = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const doc = await vscode.workspace.openTextDocument(join(folder, "a.md"));
  await vscode.window.showTextDocument(doc);
  const marks = () => vscode.languages.getDiagnostics(doc.uri).filter((d) => d.source === "Pravopys");
  const texts = () => marks().map((d) => doc.getText(d.range));
  const is = (...list) => () => JSON.stringify(texts()) === JSON.stringify(list);
  // The menu also has items by Markdown («Insert bold text») and Copilot («Fix»).
  const actions = async (d) =>
    (await vscode.commands.executeCommand("vscode.executeCodeActionProvider", doc.uri, d.range)).filter((a) => a.kind?.value === "quickfix" && (a.edit || a.command?.command === "pravopys.addWord"));

  await until("marks a word and a phrase, not code or Russian", is("пятницю", "приймати участь"));

  const forWord = (await until("corrections for the word", async () => { const list = await actions(marks()[0]); return list.length && list; })).map((a) => a.title);
  assert.equal(forWord[0], "п'ятницю");
  assert.ok(forWord.includes("Додати в мій словник: «пятницю»") && forWord.includes("Додати в словник проєкту: «пятницю»"), forWord.join());
  const forPhrase = await actions(marks()[1]);
  assert.deepEqual(forPhrase.map((a) => a.title), ["брати участь"]);

  await vscode.workspace.applyEdit(forPhrase[0].edit);
  assert.ok(doc.getText().includes("Слід брати участь."));
  await until("the fixed phrase is no longer marked", is("пятницю"));

  await vscode.commands.executeCommand("pravopys.addWord", "пятницю", vscode.ConfigurationTarget.Workspace);
  await until("an added word is accepted", is());
  await vscode.commands.executeCommand("pravopys.addWord", "лагерь", vscode.ConfigurationTarget.Global);
  const edit = new vscode.WorkspaceEdit();
  edit.insert(doc.uri, new vscode.Position(0, 0), "Їде в лагерь пятницю обєкт.\n");
  await vscode.workspace.applyEdit(edit);
  await until("both word lists work together", is("обєкт"));

  const js = await vscode.workspace.openTextDocument(join(folder, "b.js"));
  await vscode.window.showTextDocument(js);
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal(vscode.languages.getDiagnostics(js.uri).filter((d) => d.source === "Pravopys").length, 0);
  await vscode.commands.executeCommand("pravopys.check");
  assert.equal(vscode.languages.getDiagnostics(js.uri).filter((d) => d.source === "Pravopys").length, 1);
}

// VS Code loses the last lines of its own output on Linux, so the result goes to a file.
exports.run = async () => {
  const report = (text) => writeFileSync(join(vscode.workspace.workspaceFolders[0].uri.fsPath, "result.txt"), text);
  try {
    await checks();
    report("All VS Code checks passed");
  } catch (error) {
    const marks = vscode.languages.getDiagnostics().map(([uri, list]) => `${uri.path}: ${list.map((d) => `${d.source} ${d.message}`).join("; ")}`);
    const [uri] = vscode.languages.getDiagnostics().find(([, l]) => l.length) ?? [];
    const raw = uri && (await vscode.commands.executeCommand("vscode.executeCodeActionProvider", uri, vscode.languages.getDiagnostics(uri)[0].range));
    marks.push(JSON.stringify(raw?.map((x) => [x.title, x.kind?.value, !!x.edit, x.command?.command])));
    report(`${error.stack}\n${marks.join("\n")}\n${JSON.stringify(vscode.workspace.getConfiguration("pravopys").inspect("words"))}`);
    throw error;
  }
};
