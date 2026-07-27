import { EJSON } from "bson";
import type { UpdateResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<UpdateResult> => {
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

  if (body?.id === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include the `id` of the document to update.",
    });
  }

  const documentText =
    typeof body?.document === "string" ? body.document.trim() : "";

  if (!documentText) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include the replacement `document`.",
    });
  }

  // The id arrives as the relaxed EJSON the client got from find, wrapped in
  // a throwaway object because EJSON only deserializes container roots.
  // Deserialize before connecting: a malformed id never needs the cluster.
  let id: unknown;

  try {
    id = (EJSON.deserialize({ id: body.id }) as { id: unknown }).id;
  } catch (error) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid document id.",
      message: error instanceof Error ? error.message : String(error),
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
    // 11000 is a duplicate key — a conflict, not a malformed request.
    const statusCode = (error as { code?: number }).code === 11000 ? 409 : 400;

    throw createError({
      statusCode,
      statusMessage: "Could not update the document.",
      message: error instanceof Error ? error.message : String(error),
    });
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
