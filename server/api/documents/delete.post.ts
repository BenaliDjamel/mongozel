import { deleteDocumentSchema } from "#shared/api/schemas/documents";
import type { DeleteResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: deleteDocumentSchema,
  failure: "Could not delete the document.",
  write: true,
  run: async ({ client, body }): Promise<DeleteResult> => {
    const { deletedCount } = await client
      .db(body.db)
      .collection(body.collection)
      .deleteOne({ _id: body.id } as Record<string, unknown>);

    if (deletedCount === 0) {
      throw createError({
        statusCode: 404,
        statusMessage: "Document not found.",
        message: "No document has this _id — it may already be deleted.",
      });
    }

    return { deleted: true };
  },
});
