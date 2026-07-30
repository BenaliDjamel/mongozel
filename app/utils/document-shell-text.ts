import { EJSON, ObjectId } from "bson";
import { toJSString } from "mongodb-query-parser";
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
export function unescapeShellNewlines(shellText: string): string {
  let readable = "";

  for (let index = 0; index < shellText.length; index += 1) {
    const character = shellText[index];

    if (character !== "\\") {
      readable += character;
      continue;
    }

    const escaped = shellText[index + 1];

    readable += escaped === "n" ? "\n" : `\\${escaped ?? ""}`;
    index += 1;
  }

  return readable;
}

/**
 * The inverse, applied before parsing an edited draft: a raw line break
 * cannot appear inside a shell string literal, so every one of them — ours
 * from {@link unescapeShellNewlines} and any the user typed — goes back to
 * the `\n` escape the parser expects.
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
