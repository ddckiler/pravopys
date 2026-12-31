# Pravopys: український правопис

Підкреслює помилки в українському тексті просто під час набору. Працює без інтернету: словник лежить у розширенні, текст нікуди не надсилається.

- Наведіть курсор на підкреслене слово й натисніть `Ctrl+.` (`Cmd+.` на Mac), щоб вибрати виправлення.
- «Додати в мій словник» запам'ятовує слово для всіх проєктів, «Додати в словник проєкту» лише для поточного.
- Кальки теж позначаються, м'якшим підкресленням: «приймати участь» → «брати участь».
- Код у Markdown і рядки російською пропускаються.

Перевіряються Markdown, звичайний текст, повідомлення комітів, LaTeX і reStructuredText. Інший файл перевірить команда **Pravopys: Перевірити цей файл**, а список типів змінюється в налаштуванні `pravopys.languages`.

## Налаштування

| Назва | Що робить |
| --- | --- |
| `pravopys.languages` | типи файлів, які перевіряти під час набору |
| `pravopys.words` | слова, які вважати правильними; `слово*` приймає будь-яке закінчення |
| `pravopys.phrases` | позначати кальки, типово ввімкнено |
| `pravopys.strict` | лише словник ВЕСУМ, без повсякденних слів на зразок «доставка» |

Граматику, узгодження й розділові знаки розширення не перевіряє.

## In English

Offline Ukrainian spell checker. It underlines misspelled words and borrowed phrases in Markdown, plain text and commit messages, and offers corrections in the Quick Fix menu. Nothing is sent anywhere.

## Подяки й ліцензія

Працює на бібліотеці [pravopys](https://github.com/ddckiler/pravopys). Словник — [dict_uk](https://github.com/brown-uk/dict_uk) (ВЕСУМ) Андрія Рисіна, Василя Старка й команди БрУК, MPL 1.1. Рушій — Hunspell у збірці [hunspell-wasm](https://github.com/rotemdan/hunspell-wasm), MPL 1.1. Код — MIT.
