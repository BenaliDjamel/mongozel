import { EJSON } from "bson";
import type { Document } from "mongodb";

/**
 * A document as the wire carries it: relaxed EJSON keeps BSON types
 * distinguishable on the client (ObjectId -> {$oid}, Date -> {$date})
 * while numbers stay plain.
 */
export function serializeRelaxedDocument(
  document: Document,
): Record<string, unknown> {
  return EJSON.serialize(document, { relaxed: true }) as Record<string, unknown>;
}

export function serializeRelaxedDocuments(
  documents: Document[],
): Record<string, unknown>[] {
  return documents.map(serializeRelaxedDocument);
}
