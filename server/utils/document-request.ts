import { EJSON } from "bson";

/** The `db` and `collection` names every document endpoint requires. */
export function readCollectionTargetOrBadRequest(body: unknown): {
  dbName: string;
  collectionName: string;
} {
  const record = body as { db?: unknown; collection?: unknown } | null;

  const dbName = typeof record?.db === "string" ? record.db : "";
  const collectionName =
    typeof record?.collection === "string" ? record.collection : "";

  if (!dbName || !collectionName) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include `db` and `collection` names.",
    });
  }

  return { dbName, collectionName };
}

/**
 * The target document's `_id`. It arrives as the relaxed EJSON the client
 * got from find, wrapped in a throwaway object because EJSON only
 * deserializes container roots. Deserializes before any connection is made:
 * a malformed id never needs the cluster.
 */
export function readDocumentIdOrBadRequest(
  body: unknown,
  action: "update" | "delete",
): unknown {
  const record = body as { id?: unknown } | null;

  if (record?.id === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: `Body must include the \`id\` of the document to ${action}.`,
    });
  }

  try {
    return (EJSON.deserialize({ id: record.id }) as { id: unknown }).id;
  } catch (error) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid document id.",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * A failed write mapped to an HTTP error: 11000 (duplicate key) is a
 * conflict, anything else a bad request; the driver's reason is kept.
 */
export function writeErrorToHttpError(error: unknown, statusMessage: string) {
  const statusCode = (error as { code?: number }).code === 11000 ? 409 : 400;

  return createError({
    statusCode,
    statusMessage,
    message: error instanceof Error ? error.message : String(error),
  });
}
