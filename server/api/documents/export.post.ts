import type { Sort } from "mongodb";
import { exportDocumentsSchema } from "#shared/api/schemas/documents";

/** Enough for a dev tool's export; beyond this, mongoexport is the answer. */
const EXPORT_LIMIT_MAX = 100_000;

export default defineMongoHandler({
  schema: exportDocumentsSchema,
  failure: "Could not run the export query.",
  run: async ({ event, client, body }): Promise<string> => {
    const documents = await client
      .db(body.db)
      .collection(body.collection)
      .find(body.filter ?? {}, {
        projection: body.project,
        sort: body.sort as Sort | undefined,
        limit: EXPORT_LIMIT_MAX,
      })
      .toArray();

    const relaxed = serializeRelaxedDocuments(documents);

    setResponseHeader(
      event,
      "content-type",
      body.format === "json"
        ? "application/json; charset=utf-8"
        : "text/csv; charset=utf-8",
    );
    setResponseHeader(
      event,
      "content-disposition",
      `attachment; filename="${body.collection}.${body.format}"`,
    );

    return body.format === "json"
      ? JSON.stringify(relaxed, null, 2)
      : documentsToCsv(relaxed);
  },
});
