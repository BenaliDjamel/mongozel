import { EJSON } from "bson";
import { findDocumentsSchema } from "#shared/api/schemas/documents";
import type { DocumentsPage } from "#shared/types/database";

export default defineMongoHandler({
  schema: findDocumentsSchema,
  failure: "Could not run the query.",
  run: async ({ client, body }): Promise<DocumentsPage> => {
    const { filter, projection, sort } = parseFindOptions(body);

    const collection = client.db(body.db).collection(body.collection);

    // A query can parse yet still be rejected by the driver — synchronously
    // (an invalid sort direction throws while the cursor is built) or by
    // the server (unknown operator, mixed projection). The async function
    // turns the sync throw into a rejection, so both paths land in the
    // endpoint's driver-error mapping.
    async function findPage() {
      return await collection
        .find(filter, { skip: body.skip, limit: body.limit, projection, sort })
        .toArray();
    }

    const [documents, total] = await Promise.all([
      findPage(),
      body.filter
        ? collection.countDocuments(filter).catch(() => 0)
        : collection.estimatedDocumentCount().catch(() => 0),
    ]);

    return {
      // Relaxed EJSON keeps BSON types distinguishable on the client
      // (ObjectId -> {$oid}, Date -> {$date}) while numbers stay plain.
      documents: documents.map(
        (document) =>
          EJSON.serialize(document, { relaxed: true }) as Record<string, unknown>,
      ),
      total,
    };
  },
});
