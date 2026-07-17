import { EJSON, ObjectId } from "bson";
import { toJSString } from "mongodb-query-parser";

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

/** Seed for a blank insert: nothing but a fresh, visible _id. */
export function newDocumentText(): string {
  return shellText({ _id: new ObjectId() });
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
