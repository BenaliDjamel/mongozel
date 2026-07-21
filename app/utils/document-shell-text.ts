import { EJSON, ObjectId } from "bson";
import { toJSString } from "mongodb-query-parser";
import { documentSkeleton } from "./document-skeleton";
import type { QueryField } from "./query-shortcuts";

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
