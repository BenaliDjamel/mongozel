import { deleteManySchema } from "#shared/api/schemas/documents";
import type { DeleteManyResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: deleteManySchema,
  failure: "Could not delete the documents.",
  write: true,
  run: async ({ client, body }): Promise<DeleteManyResult> => {
    // An empty filter means "all documents" — the client's confirmation
    // dialog is the safeguard, as in the shell itself.
    const filter = body.filter
      ? parseShellObjectOrBadRequest(body.filter, "query filter")
      : {};

    const { deletedCount } = await client
      .db(body.db)
      .collection(body.collection)
      .deleteMany(filter);

    return { deletedCount };
  },
});
