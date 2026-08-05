import type { Document, UpdateFilter } from "mongodb";
import { updateManySchema } from "#shared/api/schemas/documents";
import type { UpdateManyResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: updateManySchema,
  failure: "Could not update the documents.",
  write: true,
  run: async ({ client, body }): Promise<UpdateManyResult> => {
    // The schema already parsed the update and enforced atomic operators;
    // an omitted filter means "all documents".
    const { matchedCount, modifiedCount } = await client
      .db(body.db)
      .collection(body.collection)
      .updateMany(body.filter ?? {}, body.update as UpdateFilter<Document>);

    return { matchedCount, modifiedCount };
  },
});
