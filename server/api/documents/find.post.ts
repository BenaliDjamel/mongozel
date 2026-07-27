import { EJSON } from "bson";
import type { Document, Sort } from "mongodb";
import type { DocumentsPage } from "#shared/types/database";

// Matches the largest page size the client offers (25 / 100 / 500).
const PAGE_LIMIT_MAX = 500;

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
  const filter = filterText
    ? parseShellObjectOrBadRequest(filterText, "query filter")
    : {};

  // Optional shell-syntax find options; empty means driver defaults.
  const projectText =
    typeof body?.project === "string" ? body.project.trim() : "";
  const projection = projectText
    ? (parseShellObjectOrBadRequest(projectText, "projection") as Document)
    : undefined;

  const sortText = typeof body?.sort === "string" ? body.sort.trim() : "";
  const sort = sortText
    ? (parseShellObjectOrBadRequest(sortText, "sort") as Sort)
    : undefined;

  const collection = client.db(dbName).collection(collectionName);

  // A query can parse yet still be rejected by the driver — synchronously
  // (an invalid sort direction throws while the cursor is built) or by the
  // server (unknown operator, mixed projection). Either way it is a bad
  // request carrying the driver's reason, not a bare 500 — as insert and
  // update already do. The async wrapper turns the sync throw into a
  // rejection, so both paths land in one catch.
  async function findDocumentsOrBadRequest() {
    try {
      return await collection
        .find(filter, { skip, limit, projection, sort })
        .toArray();
    } catch (error) {
      throw createError({
        statusCode: 400,
        statusMessage: "Could not run the query.",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const [documents, total] = await Promise.all([
    findDocumentsOrBadRequest(),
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
