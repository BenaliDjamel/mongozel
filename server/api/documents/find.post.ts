import type { Sort } from "mongodb";
import { findDocumentsSchema } from "#shared/api/schemas/documents";
import type { DocumentsPage } from "#shared/api/types";

// The total only decorates the range text, yet the response waits for it: a
// filtered count over a large collection can cost more than the page it
// annotates. Past this budget the count resolves as unknown instead of
// holding the documents back. timeoutMS, not maxTimeMS — with CSOT on the
// client, the driver overwrites an explicit maxTimeMS when it sends the
// command.
const COUNT_TIMEOUT_MS = 5_000;

export default defineMongoHandler({
  schema: findDocumentsSchema,
  failure: "Could not run the query.",
  run: async ({ client, body }): Promise<DocumentsPage> => {
    const filter = body.filter ?? {};

    const collection = client.db(body.db).collection(body.collection);

    // A query can parse yet still be rejected by the driver — synchronously
    // (an invalid sort direction throws while the cursor is built) or by
    // the server (unknown operator, mixed projection). The async function
    // turns the sync throw into a rejection, so both paths land in the
    // endpoint's driver-error mapping.
    async function findPage() {
      return await collection
        .find(filter, {
          skip: body.skip,
          limit: body.limit,
          projection: body.project,
          sort: body.sort as Sort | undefined,
        })
        .toArray();
    }

    // A count can fail while the page itself loads — views reject
    // estimatedDocumentCount, roles can lack the count action, the budget
    // above can run out. Report the total as unknown (null), not a fake 0
    // that would freeze pagination.
    const [documents, total] = await Promise.all([
      findPage(),
      body.filter
        ? collection
            .countDocuments(filter, { timeoutMS: COUNT_TIMEOUT_MS })
            .catch(() => null)
        : collection.estimatedDocumentCount().catch(() => null),
    ]);

    return {
      documents: serializeRelaxedDocuments(documents),
      total,
    };
  },
});
