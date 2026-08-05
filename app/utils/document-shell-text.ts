import { EJSON, ObjectId } from "bson";
import { toJSString } from "mongodb-query-parser";
import { parseShellValueText } from "#shared/utils/shell-value-text";
import { documentSkeleton } from "./document-skeleton";
import type { QueryField } from "./query-fields";

/** BSON values rendered as shell constructors (ObjectId('...'), ISODate('...')),
 * so the text round-trips through the same parser the server uses. */
function shellText(document: object): string {
  return toJSString(document, 2) ?? "{}";
}

/** Shell-syntax text of a relaxed-EJSON document exactly as it is — _id
 * included. This is what restores a deleted document byte-for-byte. */
export function documentToShellText(document: Record<string, unknown>): string {
  return shellText(EJSON.deserialize(document));
}

/**
 * Shell-syntax text of one relaxed-EJSON value of any shape — scalar, BSON
 * wrapper, array or object. The throwaway wrapper exists because EJSON only
 * deserializes container roots.
 */
export function valueToShellText(value: unknown): string {
  const { value: bsonValue } = EJSON.deserialize({ value }) as {
    value: unknown;
  };

  return toJSString(bsonValue, 2) ?? "null";
}

/** What every value editor in the document tree accepts, for its tooltip. */
export const VALUE_EDITOR_HINT =
  "Plain text saves as a String; shell syntax sets other types: 42, true, ObjectId('…') — Shift+Enter for a line break";

/**
 * Shell text with its `\n` escapes turned into real line breaks, so a
 * multi-line string reads as its own lines in the editor instead of one
 * unbroken run. A backslash consumes the character after it, which keeps a
 * literal backslash-then-n (`\\n` in the text) out of the substitution.
 */
export function unescapeShellNewlines(escapedText: string): string {
  let readable = "";

  for (let index = 0; index < escapedText.length; index += 1) {
    const character = escapedText[index];

    if (character !== "\\") {
      readable += character;
      continue;
    }

    const escaped = escapedText[index + 1];

    readable += escaped === "n" ? "\n" : `\\${escaped ?? ""}`;
    index += 1;
  }

  return readable;
}

/**
 * The inverse, the parse retry for an edited draft: a raw line break cannot
 * appear inside a shell string literal, so every one of them — ours from
 * {@link unescapeShellNewlines} and any the user typed — goes back to the
 * `\n` escape the parser expects. Applied only after the raw text failed to
 * parse, because between tokens a line break is legal syntax that this
 * substitution would corrupt.
 */
export function escapeShellNewlines(draftText: string): string {
  return draftText.replaceAll("\n", "\\n");
}

/** Seed for a blank insert: a fresh, visible _id first, then the
 * collection's known fields with empty values — only values left to set. */
export function newDocumentText(fields: QueryField[]): string {
  return shellText({ _id: new ObjectId(), ...documentSkeleton(fields) });
}

/**
 * Shell-syntax text of a document prepared for cloning: the source _id is
 * replaced by a freshly generated ObjectId, shown first — the user can copy
 * the new id or set their own before saving (a kept id would collide).
 */
export function cloneDocumentText(document: Record<string, unknown>): string {
  const { _id, ...clonedFields } = document;

  return shellText({ _id: new ObjectId(), ...EJSON.deserialize(clonedFields) });
}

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
 * syntax stays invalid. Line breaks the multiline editor allowed parse as
 * typed — legal between the tokens of a multi-line object or array — with
 * an escaped retry for the one place they are not legal, inside a string
 * literal; in the fallback String they stay verbatim.
 */
export function parseValueDraft(
  draftText: string,
): ParsedShellValue | undefined {
  let parsed = parseShellValue(draftText);

  if (!parsed && draftText.includes("\n")) {
    parsed = parseShellValue(escapeShellNewlines(draftText));
  }

  if (parsed) return parsed;

  const trimmed = draftText.trim();

  if (!trimmed) return undefined;
  if (SYNTAX_OPENERS.has(trimmed[0]!)) return undefined;
  if (CONSTRUCTOR_CALL.test(trimmed)) return undefined;

  return { value: trimmed };
}
