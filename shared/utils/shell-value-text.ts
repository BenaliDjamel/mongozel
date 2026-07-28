import { parseFilter } from "mongodb-query-parser";

/** How one piece of shell-syntax value text parsed. */
export type ShellValueParse =
  | { outcome: "empty" }
  | { outcome: "syntax-error"; message: string }
  /** Parsed, but not expressible as a value — bare identifiers (an unfilled
   * `collection` placeholder), function calls, and similar. */
  | { outcome: "unevaluable" }
  | { outcome: "value"; value: unknown };

/**
 * One shell-syntax value ("42", "'text'", "{ a: 1 }", "[1, 2]") parsed into
 * its real BSON form by the same parser Compass uses. The text is wrapped as
 * `{ value: (…) }` so scalars parse as values and — unlike a bare parseFilter
 * call — a legitimate empty-string value stays distinguishable from the
 * parser's empty-string "could not evaluate" sentinel. The wrapper newlines
 * keep a trailing line comment from swallowing the closing brace, and the
 * key-count check rejects text that smuggled extra fields past the wrapper.
 */
export function parseShellValueText(text: string): ShellValueParse {
  const trimmed = text.trim();

  if (!trimmed) return { outcome: "empty" };

  let parsed: unknown;

  try {
    parsed = parseFilter(`{ value: (\n${trimmed}\n) }`);
  } catch (error) {
    return {
      outcome: "syntax-error",
      message: error instanceof Error ? error.message : String(error),
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { outcome: "unevaluable" };
  }

  const keys = Object.keys(parsed);

  if (keys.length !== 1 || keys[0] !== "value") {
    return { outcome: "unevaluable" };
  }

  return { outcome: "value", value: (parsed as { value: unknown }).value };
}
