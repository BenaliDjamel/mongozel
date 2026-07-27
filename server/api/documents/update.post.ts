import type { UpdateResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<UpdateResult> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);
  const id = readDocumentIdOrBadRequest(body, "update");

  const documentText =
    typeof body?.document === "string" ? body.document.trim() : "";

  if (!documentText) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include the replacement `document`.",
    });
  }

  const replacement = parseShellObjectOrBadRequest(documentText, "document");

  const client = await mongoClientFromBody(body);
  const collection = client.db(dbName).collection(collectionName);

  // The client edits in relaxed EJSON, which collapsed Int32/Long/Double
  // into plain numbers — fetch the stored document with its scalar types
  // unpromoted and graft them back onto every unchanged value, so a save
  // never rewrites the types of fields the user did not touch.
  const stored = await collection.findOne(
    { _id: id } as Record<string, unknown>,
    { promoteValues: false },
  );

  if (!stored) {
    throw createError({
      statusCode: 404,
      statusMessage: "Document not found.",
      message: "No document has this _id — it may already be deleted.",
    });
  }

  const typedReplacement = withStoredBsonTypes(replacement, stored) as Record<
    string,
    unknown
  >;

  let matchedCount: number;

  try {
    ({ matchedCount } = await collection.replaceOne(
      { _id: id } as Record<string, unknown>,
      typedReplacement,
    ));
  } catch (error) {
    throw writeErrorToHttpError(error, "Could not update the document.");
  }

  if (matchedCount === 0) {
    throw createError({
      statusCode: 404,
      statusMessage: "Document not found.",
      message: "No document has this _id — it may have been deleted.",
    });
  }

  return { updated: true };
});
