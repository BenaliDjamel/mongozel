import type { InsertResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<InsertResult> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);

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
    throw writeErrorToHttpError(error, "Could not insert the document.");
  }
});
