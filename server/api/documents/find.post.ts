import { EJSON } from "bson";
import { parseFilter } from "mongodb-query-parser";
import type { DocumentsPage } from "#shared/types/database";

const PAGE_LIMIT_MAX = 50;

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

  // Shell-syntax query string, parsed into real BSON values (ObjectId, ...)
  // by the same parser Compass uses. Empty means "match all documents".
  const filterText = typeof body?.filter === "string" ? body.filter.trim() : "";

  let filter: Record<string, unknown> = {};

  if (filterText) {
    try {
      filter = parseFilter(filterText);
    } catch (error) {
      throw createError({
        statusCode: 400,
        statusMessage: "Invalid query filter.",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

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
