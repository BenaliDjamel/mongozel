import { EJSON } from "bson";
import { parseShellValueText } from "#shared/utils/shell-value-text";
import { escapeShellNewlines } from "./document-shell-text";

/** A parsed value; the wrapper keeps null and undefined distinguishable
 * from "did not parse". */
export interface ParsedShellValue {
  value: unknown;
}

/**
 * One shell-syntax value ("42", "'text'", "ObjectId('…')", "[1, 2]") parsed
 * into its relaxed-EJSON form — the same grammar the server accepts for
 * whole documents, applied to a single value. Returns undefined when the
 * text does not parse.
 */
export function parseShellValue(text: string): ParsedShellValue | undefined {
  const parsed = parseShellValueText(text);

  if (parsed.outcome !== "value") return undefined;

  const relaxed = EJSON.serialize(
    { value: parsed.value },
    { relaxed: true },
  ) as { value: unknown };

  return { value: relaxed.value };
}

/** Openers of shell syntax the user visibly started but got wrong — an
 * unterminated quote, object, array or template literal. Falling back
 * would save the typo as literal text, so these keep their error ring. */
const SYNTAX_OPENERS = new Set(["'", '"', "`", "{", "["]);

/** A constructor call gone wrong (`ObjectId(…` with a bad argument or a
 * missing paren) — attempted syntax too, never prose. */
const CONSTRUCTOR_CALL = /^[A-Za-z_$][\w$]*\s*\(/;

/**
 * A value editor's draft parsed for staging. Shell syntax wins ("42",
 * "'text'", "ObjectId('…')"), and a draft that reads as prose falls back to
 * a String — the editor pre-selects the whole quoted value, so typing a
 * replacement naturally produces unquoted text, which must stage instead of
 * being silently refused. Only text that reads as attempted-but-broken
 * syntax stays invalid. Line breaks the multiline editor allowed are
 * escaped for the parser and kept verbatim in the fallback String.
 */
export function parseValueDraft(
  draftText: string,
): ParsedShellValue | undefined {
  const parsed = parseShellValue(escapeShellNewlines(draftText));

  if (parsed) return parsed;

  const trimmed = draftText.trim();

  if (!trimmed) return undefined;
  if (SYNTAX_OPENERS.has(trimmed[0]!)) return undefined;
  if (CONSTRUCTOR_CALL.test(trimmed)) return undefined;

  return { value: trimmed };
}
