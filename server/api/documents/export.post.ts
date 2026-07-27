import { EJSON } from "bson";
import type { Document, Sort } from "mongodb";

/** Enough for a dev tool's export; beyond this, mongoexport is the answer. */
const EXPORT_LIMIT_MAX = 100_000;

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<string> => {
  const body = await readBody(event).catch(() => null);

  const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);

  const format = body?.format;

  if (format !== "json" && format !== "csv") {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include `format`: json or csv.",
    });
  }

  // Shell-syntax find options, exactly as the find endpoint takes them.
  const filterText = typeof body?.filter === "string" ? body.filter.trim() : "";
  const filter = filterText
    ? parseShellObjectOrBadRequest(filterText, "query filter")
    : {};

  const projectText =
    typeof body?.project === "string" ? body.project.trim() : "";
  const projection = projectText
    ? (parseShellObjectOrBadRequest(projectText, "projection") as Document)
    : undefined;

  const sortText = typeof body?.sort === "string" ? body.sort.trim() : "";
  const sort = sortText
    ? (parseShellObjectOrBadRequest(sortText, "sort") as Sort)
    : undefined;

  const client = await mongoClientFromBody(body);

  let documents;

  try {
    documents = await client
      .db(dbName)
      .collection(collectionName)
      .find(filter, { projection, sort, limit: EXPORT_LIMIT_MAX })
      .toArray();
  } catch (error) {
    // Parsed but server-rejected query — a bad request, not a 500.
    throw createError({
      statusCode: 400,
      statusMessage: "Could not run the export query.",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  const relaxed = documents.map(
    (document) =>
      EJSON.serialize(document, { relaxed: true }) as Record<string, unknown>,
  );

  setResponseHeader(
    event,
    "content-type",
    format === "json"
      ? "application/json; charset=utf-8"
      : "text/csv; charset=utf-8",
  );
  setResponseHeader(
    event,
    "content-disposition",
    `attachment; filename="${collectionName}.${format}"`,
  );

  return format === "json"
    ? JSON.stringify(relaxed, null, 2)
    : documentsToCsv(relaxed);
});
