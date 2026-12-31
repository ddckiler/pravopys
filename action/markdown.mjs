const blank = (s) => s.replace(/[^\n]/g, " ");

/** Code in Markdown is not prose. Blanks keep every position where it was. */
export const withoutCode = (text) =>
  text.replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\2[`~]*[ \t]*$|$(?![\s\S]))/gm, blank).replace(/(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g, blank);
