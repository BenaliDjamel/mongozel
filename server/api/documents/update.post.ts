import { updateDocumentSchema } from "#shared/api/schemas/documents";
import type { UpdateResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: updateDocumentSchema,
  failure: "Could not update the document.",
  write: true,
  run: async ({ client, body }): Promise<UpdateResult> => {
    const replacement = parseShellObjectOrBadRequest(body.document, "document");

    const collection = client.db(body.db).collection(body.collection);

    // The client edits in relaxed EJSON, which collapsed Int32/Long/Double
    // into plain numbers — fetch the stored document with its scalar types
    // unpromoted and graft them back onto every unchanged value, so a save
    // never rewrites the types of fields the user did not touch.
    const stored = await collection.findOne(
      { _id: body.id } as Record<string, unknown>,
      { promoteValues: false },
    );

    if (!stored) {
      throw createError({
        statusCode: 404,
        statusMessage: "Document not found.",
        message: "No document has this _id — it may already be deleted.",
      });
    }

    const typedReplacement = withStoredBsonTypes(replacement, stored) as Record<
      string,
      unknown
    >;

    const { matchedCount } = await collection.replaceOne(
      { _id: body.id } as Record<string, unknown>,
      typedReplacement,
    );

    if (matchedCount === 0) {
      throw createError({
        statusCode: 404,
        statusMessage: "Document not found.",
        message: "No document has this _id — it may have been deleted.",
      });
    }

    return { updated: true };
  },
});
