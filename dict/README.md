# Dictionary

`uk_UA.aff.gz` and `uk_UA.dic.gz` are the unchanged files, compressed with gzip, from [dict_uk 6.8.6](https://github.com/brown-uk/dict_uk/releases/tag/v6.8.6), file `hunspell-uk_UA_6.8.6_nolat.zip`.

Authors: Andriy Rysin, Vasyl Starko and the BrUK team. Rysin, A., Starko, V. Large Electronic Dictionary of Ukrainian (VESUM). 2005–2026. Available at: https://vesum.nlp.net.ua/

License: Mozilla Public License 1.1, as stated in [distr/hunspell](https://github.com/brown-uk/dict_uk/tree/master/distr/hunspell). The text is in `MPL-1.1.txt`. The source data and build scripts are in the dict_uk repository.

SHA-256 of the unpacked files:

- `uk_UA.aff` 3222e8d5f88fd1db291a74c59e8fc5541bb2cc3d3ac29c6882df4f3dbb051a32
- `uk_UA.dic` b73062ada50324d2575121c9734c18789d67eb4502af6ae12ed62def7d0528b4

To update: take both files from a newer release, compress them with `gzip -9n`, change the version and the sums here and in the two READMEs, run `npm test`.
