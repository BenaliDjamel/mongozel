export type QueryTokenType =
  | "key"
  | "operator"
  | "string"
  | "number"
  | "constructor"
  | "keyword"
  | "punctuation"
  | "plain";

export interface QueryHighlightToken {
  text: string;
  type: QueryTokenType;
}

// Unterminated strings ((?:"|$)) keep the color stable while one is typed.
const STRING = /^(?:"(?:[^"\\]|\\.)*(?:"|$)|'(?:[^'\\]|\\.)*(?:'|$))/;

const NUMBER = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/;

const WORD = /^[$A-Za-z_][\w$]*/;

const WHITESPACE = /^\s+/;

const KEYWORDS = new Set(["true", "false", "null", "undefined"]);

/** Best-effort shell-syntax tokens for highlighting; never fails on partial input. */
export function tokenizeQuery(query: string): QueryHighlightToken[] {
  const tokens: QueryHighlightToken[] = [];
  let rest = query;

  while (rest) {
    const token = nextToken(rest);

    tokens.push(token);
    rest = rest.slice(token.text.length);
  }

  return tokens;
}

function nextToken(rest: string): QueryHighlightToken {
  const whitespace = WHITESPACE.exec(rest);
  if (whitespace) return { text: whitespace[0], type: "plain" };

  const string = STRING.exec(rest);
  if (string) return { text: string[0], type: "string" };

  const number = NUMBER.exec(rest);
  if (number) return { text: number[0], type: "number" };

  const word = WORD.exec(rest);
  if (word) {
    return {
      text: word[0],
      type: wordType(word[0], rest.slice(word[0].length)),
    };
  }

  return { text: rest[0]!, type: "punctuation" };
}

/** A word is classified by what follows it: "(" makes a constructor, ":" a key. */
function wordType(word: string, after: string): QueryTokenType {
  if (KEYWORDS.has(word)) return "keyword";

  const following = after.trimStart()[0];

  if (following === "(") return "constructor";
  if (following === ":") return word.startsWith("$") ? "operator" : "key";

  return word.startsWith("$") ? "operator" : "plain";
}
