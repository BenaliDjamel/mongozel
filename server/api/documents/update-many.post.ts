import type { Document, UpdateFilter } from "mongodb";
import { updateManySchema } from "#shared/api/schemas/documents";
import type { UpdateManyResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: updateManySchema,
  failure: "Could not update the documents.",
  write: true,
  run: async ({ client, body }): Promise<UpdateManyResult> => {
    const update = parseShellObjectOrBadRequest(body.update, "update document");

    // updateMany takes only atomic operators; a plain document here would be
    // a replace-shaped mistake that MongoDB rejects with a cryptic error.
    const operatorKeys = Object.keys(update);

    if (
      operatorKeys.length === 0 ||
      operatorKeys.some((key) => !key.startsWith("$"))
    ) {
      throw createError({
        statusCode: 400,
        statusMessage:
          "The update must use atomic operators, e.g. { $set: { field: value } }.",
      });
    }

    // Shell-syntax query string; empty means "all documents".
    const filter = body.filter
      ? parseShellObjectOrBadRequest(body.filter, "query filter")
      : {};

    const { matchedCount, modifiedCount } = await client
      .db(body.db)
      .collection(body.collection)
      .updateMany(filter, update as UpdateFilter<Document>);

    return { matchedCount, modifiedCount };
  },
});
