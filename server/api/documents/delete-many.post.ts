import type { DeleteManyResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DeleteManyResult> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);

  // Shell-syntax query string; empty means "all documents" — the client's
  // confirmation dialog is the safeguard, as in the shell itself.
  const filterText = typeof body?.filter === "string" ? body.filter.trim() : "";
  const filter = filterText
    ? parseShellObjectOrBadRequest(filterText, "query filter")
    : {};

  const client = await mongoClientFromBody(body);

  try {
    const { deletedCount } = await client
      .db(dbName)
      .collection(collectionName)
      .deleteMany(filter);

    return { deletedCount };
  } catch (error) {
    throw writeErrorToHttpError(error, "Could not delete the documents.");
  }
});
