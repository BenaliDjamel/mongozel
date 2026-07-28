import { insertDocumentSchema } from "#shared/api/schemas/documents";
import type { InsertResult } from "#shared/types/database";

export default defineMongoHandler({
  schema: insertDocumentSchema,
  failure: "Could not insert the document.",
  run: async ({ client, body }): Promise<InsertResult> => {
    const document = parseShellObjectOrBadRequest(body.document, "document");

    const { insertedId } = await client
      .db(body.db)
      .collection(body.collection)
      .insertOne(document);

    return { insertedId: String(insertedId) };
  },
});
