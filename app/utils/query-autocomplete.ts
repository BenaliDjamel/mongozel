export interface QueryToken {
  /** The partial word being typed. */
  text: string;
  /** Index in the query where the token starts. */
  start: number;
  /** Keys get field suggestions, values get BSON constructors. */
  position: "key" | "value";
}

export interface QuerySuggestion {
  label: string;
  kind: "field" | "bson";
  insert: string;
  /** Cursor position inside `insert` after accepting; defaults to its end. */
  cursorOffset?: number;
  description?: string;
}

const TOKEN_CHARACTERS = /[\w.$]/;

const WHITESPACE = /\s/;

const PLAIN_IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Constructors the query parser understands, as Compass suggests them. */
const BSON_SUGGESTIONS: QuerySuggestion[] = [
  bsonSuggestion("ObjectId('')", "BSON ObjectId type"),
  bsonSuggestion("ISODate('')", "BSON Date from an ISO-8601 string"),
  bsonSuggestion("Date('')", "BSON Date"),
  bsonSuggestion("UUID('')", "Binary UUID"),
  bsonSuggestion("NumberLong('')", "64-bit integer"),
  bsonSuggestion("NumberInt('')", "32-bit integer"),
  bsonSuggestion("NumberDecimal('')", "128-bit decimal"),
  bsonSuggestion("MinKey()", "Smallest BSON value"),
  bsonSuggestion("MaxKey()", "Largest BSON value"),
];

function bsonSuggestion(insert: string, description: string): QuerySuggestion {
  const emptyQuotes = insert.indexOf("''");

  return {
    label: insert.slice(0, insert.indexOf("(")),
    kind: "bson",
    insert,
    cursorOffset: emptyQuotes === -1 ? undefined : emptyQuotes + 1,
    description,
  };
}

function fieldSuggestion(fieldPath: string): QuerySuggestion {
  return { label: fieldPath, kind: "field", insert: fieldPath };
}

/**
 * The partial token being typed at the cursor, or undefined when nothing
 * should be suggested there. Keys follow "{", "," or the start of the query,
 * optionally behind an opening quote. Bare words after ":" or "[" are value
 * positions — a quote there wraps a string literal, so nothing is suggested.
 */
export function queryTokenAt(
  query: string,
  cursor: number,
): QueryToken | undefined {
  let start = cursor;

  while (start > 0 && TOKEN_CHARACTERS.test(query[start - 1]!)) start -= 1;

  const text = query.slice(start, cursor);
  if (!text) return undefined;

  let before = start - 1;
  const quoted = before >= 0 && "\"'".includes(query[before]!);

  if (quoted) before -= 1;

  // Multi-line queries put the structural character on the previous line.
  while (before >= 0 && WHITESPACE.test(query[before]!)) before -= 1;

  const structuralCharacter = before >= 0 ? query[before] : undefined;

  if (structuralCharacter === undefined || "{,".includes(structuralCharacter)) {
    return { text, start, position: "key" };
  }

  if (!quoted && ":[".includes(structuralCharacter)) {
    return { text, start, position: "value" };
  }

  return undefined;
}

/** Suggestions for the token at the cursor, best matches first. */
export function querySuggestionsAt(
  query: string,
  cursor: number,
  fieldPaths: string[],
  limit: number,
): { token: QueryToken; suggestions: QuerySuggestion[] } | undefined {
  const token = queryTokenAt(query, cursor);
  if (!token) return undefined;

  const candidates =
    token.position === "key"
      ? fieldPaths.filter((path) => path !== token.text).map(fieldSuggestion)
      : BSON_SUGGESTIONS;

  const suggestions = rankMatches(candidates, token.text).slice(0, limit);

  return suggestions.length ? { token, suggestions } : undefined;
}

/** Case-insensitive substring matches, prefix matches ranked first. */
function rankMatches(
  candidates: QuerySuggestion[],
  tokenText: string,
): QuerySuggestion[] {
  const needle = tokenText.toLowerCase();

  return candidates
    .filter((candidate) => candidate.label.toLowerCase().includes(needle))
    .sort((a, b) => {
      const aIsPrefix = a.label.toLowerCase().startsWith(needle) ? 0 : 1;
      const bIsPrefix = b.label.toLowerCase().startsWith(needle) ? 0 : 1;

      return aIsPrefix - bIsPrefix || a.label.localeCompare(b.label);
    });
}

/** The query with the suggestion inserted in place of the token. */
export function applyQuerySuggestion(
  query: string,
  token: QueryToken,
  cursor: number,
  suggestion: QuerySuggestion,
): { query: string; cursor: number } {
  const insertion = insertionText(query, token, suggestion);
  const cursorOffset =
    suggestion.kind === "bson" && suggestion.cursorOffset !== undefined
      ? suggestion.cursorOffset
      : insertion.length;

  return {
    query: query.slice(0, token.start) + insertion + query.slice(cursor),
    cursor: token.start + cursorOffset,
  };
}

/** Dotted field paths are quoted (shell syntax requires it) unless the user already opened a quote. */
function insertionText(
  query: string,
  token: QueryToken,
  suggestion: QuerySuggestion,
): string {
  if (suggestion.kind === "bson") return suggestion.insert;

  const alreadyQuoted =
    token.start > 0 && "\"'".includes(query[token.start - 1]!);

  return alreadyQuoted || PLAIN_IDENTIFIER.test(suggestion.insert)
    ? suggestion.insert
    : `"${suggestion.insert}"`;
}
