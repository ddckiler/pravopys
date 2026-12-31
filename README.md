# pravopys

[![CI](https://github.com/ddckiler/pravopys/actions/workflows/ci.yml/badge.svg)](https://github.com/ddckiler/pravopys/actions/workflows/ci.yml)

Offline Ukrainian spell checker for Node.js and browsers. Give it a text, get the misspelled words with their positions and suggestions.

[Українською](README.uk.md)

```js
import { loadPravopys } from "pravopys";

const uk = await loadPravopys();
uk.check("Ми їдемо у пятницю");
// [{ word: "пятницю", index: 11, suggestions: ["п'ятницю", ...] }]
```

The dictionary is in the package and the check runs on the spot: the text is never sent anywhere.

## Install

```sh
npm install pravopys
```

Node.js 20 or newer, ES modules.

## In the browser

The same import works with Vite and webpack 5. Without a bundler, use a CDN:

```html
<script type="module">
  import { loadPravopys } from "https://cdn.jsdelivr.net/npm/pravopys@0.3/dist/browser/pravopys.js";

  const uk = await loadPravopys();
  console.log(uk.check("Ми їдемо у пятницю"));
</script>
```

The browser downloads about 2 MB once, the dictionary and the engine, so call `loadPravopys()` when the user needs it and not on page load. For long texts with suggestions use a Web Worker, so that the page does not freeze.

In Next.js, client components need no setup. To use pravopys on the server as well, keep it out of the server bundle:

```js
// next.config.mjs
export default { serverExternalPackages: ["pravopys"] };
```

If your site has a Content Security Policy, `script-src` needs `'wasm-unsafe-eval'`.

## What it handles

- The 2019 orthography: «проєкт» is right, «проект» is not.
- Every apostrophe people type (`'`, `’`, `ʼ` and others). Suggestions keep the one the author used.
- Stress marks, soft hyphens and decomposed Unicode.
- Latin letters hidden in a Ukrainian word, such as «cлово» with a Latin «c».
- Typical mistakes first: «сімя» gives «сім'я», «обєкт» gives «об'єкт».
- Everyday words that the dictionary leaves out on purpose or does not have yet, in every form: «доставка», «папка», «логін», «лайк». Misspellings such as «скидка» are still reported.
- It skips Latin words, numbers, links, e-mails, hashtags and short abbreviations.

Borrowed phrases («приймати участь» for «брати участь») are found by a separate function, `checkPhrases`.

## What it does not do

- No grammar or agreement: «великий хата» passes.
- No context: a real word in the wrong place passes. Only `checkPhrases` finds «будь-ласка».
- Unknown names and rare terms are reported as mistakes. Add them with `words`.
- Abbreviations of up to five capital letters are not checked.

On eight Ukrainian Wikipedia articles (57,759 words) it reported 2.4% of the words. The most frequent were quotes in Russian, foreign names and scientific terms.

## API

### `loadPravopys({ words, strict })`

Loads the dictionary. Do it once and reuse the result: it takes about 0.3 s and 150 MB of memory on an Apple silicon laptop.

`words` are extra words to accept. Case does not matter, and `*` at the end accepts any ending:

```js
const uk = await loadPravopys({ words: ["тасколад*", "вайбкодинг"] });
uk.check("Працюємо з Тасколадом"); // []
```

`strict: true` keeps to the VESUM dictionary: «доставка» is then reported, because VESUM recommends «доставляння».

### `check(text, { suggestions })`

Returns `{ word, index, suggestions }` for every mistake, in order. `text.slice(index, index + word.length)` is always `word`.

`suggestions` is how many to look up, 5 by default. Looking them up takes 20–100 ms for each new word. Pass `0` when you only need the words: a long article then takes a fraction of a second.

### `checkPhrases(text)`

Finds well-known borrowings in which every single word is right. It needs no dictionary:

```js
import { checkPhrases } from "pravopys";

checkPhrases("Ми приймаємо активну участь");
// [{ word: "приймаємо активну участь", index: 3, suggestions: ["беремо активну участь"] }]
```

The list is short on purpose: only what style guides agree on, and only where no other meaning fits. «На протязі року» is reported, «стояти на протязі» (in a draught) is not.

### Other methods

- `isCorrect(word)` returns true for a known word and for anything that is not checked, such as Latin script.
- `suggest(word, limit)` returns corrections for one word.
- `addWords(words)` adds words later.
- `dispose()` frees the memory.

## Command line

```sh
npx pravopys README.uk.md docs/*.md
```

```
docs/intro.md:12:8  обєкт → об'єкт
```

It exits with 1 when it finds mistakes, so it works as a CI step. `--words file.txt` accepts the words from a file, one per line. `--phrases` also finds borrowed phrases. `--strict`, `--json` and `--no-suggestions` are there too.

## VS Code extension

Underlines mistakes as you type and offers corrections. Install it from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=ddckiler.pravopys); the code is in [vscode/](vscode/README.md).

## GitHub Action

Marks mistakes right in the pull request and lists them all in the job summary:

```yaml
# .github/workflows/pravopys.yml
name: Pravopys
on: pull_request
permissions:
  contents: read
jobs:
  spelling:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: ddckiler/pravopys@action-v1
        with:
          files: |
            docs/uk/**/*.md
            README.uk.md
          words: .github/words.txt
```

`files` are the files to check, all `.md` files by default; start a line with `!` to leave some out. `words` is an optional file with words to accept, one per line. Borrowed phrases are shown as warnings and never fail the job; `phrases: false` turns them off. With `fail: false` mistakes are marked but the job passes. Code in Markdown is skipped.

## Credits and license

The dictionary is [dict_uk](https://github.com/brown-uk/dict_uk) 6.8.6 (VESUM) by Andriy Rysin, Vasyl Starko and the BrUK team, in its Hunspell build. The engine is [Hunspell](https://github.com/hunspell/hunspell), compiled to WebAssembly by [hunspell-wasm](https://github.com/rotemdan/hunspell-wasm).

> Rysin, A., Starko, V. Large Electronic Dictionary of Ukrainian (VESUM). 2005–2026. Available at: https://vesum.nlp.net.ua/

The code is [MIT](LICENSE). The browser build includes hunspell-wasm under MPL 1.1. The files in `dict/` are under [MPL 1.1](dict/MPL-1.1.txt), see [dict/README.md](dict/README.md).

pravopys grew out of [Testy](https://github.com/ddckiler/testy), an offline quiz app for teachers. Made by Dmytro Dovhyi at [akula&Co](https://akulaco.com.ua).
