import type { DeleteResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DeleteResult> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);
  const id = readDocumentIdOrBadRequest(body, "delete");

  const client = await mongoClientFromBody(body);

  const { deletedCount } = await client
    .db(dbName)
    .collection(collectionName)
    .deleteOne({ _id: id } as Record<string, unknown>);

  if (deletedCount === 0) {
    throw createError({
      statusCode: 404,
      statusMessage: "Document not found.",
      message: "No document has this _id — it may already be deleted.",
    });
  }

  return { deleted: true };
});
