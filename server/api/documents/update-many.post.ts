import type { UpdateFilter, Document } from "mongodb";
import type { UpdateManyResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<UpdateManyResult> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);

  const updateText = typeof body?.update === "string" ? body.update.trim() : "";

  if (!updateText) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include the `update` document.",
    });
  }

  const update = parseShellObjectOrBadRequest(updateText, "update document");

  // updateMany takes only atomic operators; a plain document here would be
  // a replace-shaped mistake that MongoDB rejects with a cryptic error.
  const operatorKeys = Object.keys(update);

  if (
    operatorKeys.length === 0 ||
    operatorKeys.some((key) => !key.startsWith("$"))
  ) {
    throw createError({
      statusCode: 400,
      statusMessage:
        "The update must use atomic operators, e.g. { $set: { field: value } }.",
    });
  }

  // Shell-syntax query string; empty means "all documents".
  const filterText = typeof body?.filter === "string" ? body.filter.trim() : "";
  const filter = filterText
    ? parseShellObjectOrBadRequest(filterText, "query filter")
    : {};

  const client = await mongoClientFromBody(body);

  try {
    const { matchedCount, modifiedCount } = await client
      .db(dbName)
      .collection(collectionName)
      .updateMany(filter, update as UpdateFilter<Document>);

    return { matchedCount, modifiedCount };
  } catch (error) {
    throw writeErrorToHttpError(error, "Could not update the documents.");
  }
});
