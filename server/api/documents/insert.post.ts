import type { InsertResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<InsertResult> => {
  const body = await readBody(event).catch(() => null);

  const dbName = typeof body?.db === "string" ? body.db : "";
  const collectionName =
    typeof body?.collection === "string" ? body.collection : "";

  if (!dbName || !collectionName) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include `db` and `collection` names.",
    });
  }

  const documentText =
    typeof body?.document === "string" ? body.document.trim() : "";

  if (!documentText) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include the `document` to insert.",
    });
  }

  // Parse before connecting: a malformed document never needs the cluster.
  const document = parseShellObjectOrBadRequest(documentText, "document");

  const client = await mongoClientFromBody(body);

  try {
    const { insertedId } = await client
      .db(dbName)
      .collection(collectionName)
      .insertOne(document);

    return { insertedId: String(insertedId) };
  } catch (error) {
    // 11000 is a duplicate _id — a conflict, not a malformed request.
    const statusCode = (error as { code?: number }).code === 11000 ? 409 : 400;

    throw createError({
      statusCode,
      statusMessage: "Could not insert the document.",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
