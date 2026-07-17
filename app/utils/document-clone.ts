import { EJSON, ObjectId } from "bson";
import { toJSString } from "mongodb-query-parser";

/**
 * Shell-syntax text of a document prepared for cloning: the source _id is
 * replaced by a freshly generated ObjectId, shown first — the user can copy
 * the new id or set their own before saving (a kept id would collide). BSON
 * wrappers render as constructors (ObjectId('...'), ISODate('...')), so the
 * text round-trips through the same parser the query bar uses.
 */
export function cloneDocumentText(document: Record<string, unknown>): string {
  const { _id, ...clonedFields } = document;

  const clone = { _id: new ObjectId(), ...EJSON.deserialize(clonedFields) };

  return toJSString(clone, 2) ?? "{}";
}
