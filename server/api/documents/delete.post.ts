import { EJSON } from "bson";
import type { DeleteResult } from "#shared/types/database";

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DeleteResult> => {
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
      statusMessage: "Body must include the `id` of the document to delete.",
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
