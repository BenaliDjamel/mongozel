/** Shell-syntax details shared by the query editing utils. */

const PLAIN_IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

export const WHITESPACE = /\s/;

/** Shell syntax requires quoting keys that are not plain identifiers (dotted paths, dashes…). */
export function quoteFieldKey(path: string): string {
  return PLAIN_IDENTIFIER.test(path) ? path : `"${path}"`;
}

/** Caret position between a template's empty quotes (`''`), or undefined when it has none. */
export function caretBetweenEmptyQuotes(text: string): number | undefined {
  const emptyQuotes = text.indexOf("''");

  return emptyQuotes === -1 ? undefined : emptyQuotes + 1;
}
