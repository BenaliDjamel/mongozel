import { insertDocumentSchema } from "#shared/api/schemas/documents";
import type { InsertResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: insertDocumentSchema,
  failure: "Could not insert the document.",
  write: true,
  run: async ({ client, body }): Promise<InsertResult> => {
    const { insertedId } = await client
      .db(body.db)
      .collection(body.collection)
      .insertOne(body.document);

    return { insertedId: String(insertedId) };
  },
});
