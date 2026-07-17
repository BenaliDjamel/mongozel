import { EJSON } from "bson";
import { toJSString } from "mongodb-query-parser";

/**
 * Shell-syntax text of a document prepared for cloning: the _id is dropped
 * (a copied id would collide — the server assigns a fresh one) and BSON
 * wrappers render as constructors (ObjectId('...'), ISODate('...')), so the
 * text round-trips through the same parser the query bar uses.
 */
export function cloneDocumentText(document: Record<string, unknown>): string {
  const { _id, ...clonedFields } = document;

  return toJSString(EJSON.deserialize(clonedFields), 2) ?? "{}";
}
