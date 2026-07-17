import { EJSON } from "bson";
import { parseFilter } from "mongodb-query-parser";
import type { DocumentsPage } from "#shared/types/database";

// Matches the largest page size the client offers (25 / 100 / 500).
const PAGE_LIMIT_MAX = 500;

/**
 * A shell-syntax filter parsed into real BSON values (ObjectId, ...) by the
 * same parser Compass uses. Throws a 400 when it does not parse — or parses
 * to a bare expression ("42"), since only an object can go to find().
 */
function parseFilterOrBadRequest(filterText: string): Record<string, unknown> {
  let parsed: unknown;

  try {
    parsed = parseFilter(filterText);
  } catch (error) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid query filter.",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid query filter.",
      message: "A query filter must be an object.",
    });
  }

  return parsed as Record<string, unknown>;
}

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DocumentsPage> => {
  const body = await readBody(event).catch(() => null);
  const client = await mongoClientFromBody(body);

  const dbName = typeof body?.db === "string" ? body.db : "";
  const collectionName =
    typeof body?.collection === "string" ? body.collection : "";

  if (!dbName || !collectionName) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include `db` and `collection` names.",
    });
  }

  const skip = Math.max(0, Math.trunc(Number(body?.skip)) || 0);
  const limit = Math.min(
    PAGE_LIMIT_MAX,
    Math.max(1, Math.trunc(Number(body?.limit)) || 20),
  );

  // Shell-syntax query string; empty means "match all documents".
  const filterText = typeof body?.filter === "string" ? body.filter.trim() : "";
  const filter = filterText ? parseFilterOrBadRequest(filterText) : {};

  const collection = client.db(dbName).collection(collectionName);

  const [documents, total] = await Promise.all([
    collection.find(filter, { skip, limit }).toArray(),
    filterText
      ? collection.countDocuments(filter).catch(() => 0)
      : collection.estimatedDocumentCount().catch(() => 0),
  ]);

  return {
    // Relaxed EJSON keeps BSON types distinguishable on the client
    // (ObjectId -> {$oid}, Date -> {$date}) while numbers stay plain.
    documents: documents.map(
      (doc) => EJSON.serialize(doc, { relaxed: true }) as Record<string, unknown>,
    ),
    total,
  };
});
