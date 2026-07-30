import { EJSON } from "bson";
import type { Document } from "mongodb";

/**
 * Documents as the wire carries them: relaxed EJSON keeps BSON types
 * distinguishable on the client (ObjectId -> {$oid}, Date -> {$date})
 * while numbers stay plain.
 */
export function serializeRelaxedDocuments(
  documents: Document[],
): Record<string, unknown>[] {
  return documents.map(
    (document) =>
      EJSON.serialize(document, { relaxed: true }) as Record<string, unknown>,
  );
}
