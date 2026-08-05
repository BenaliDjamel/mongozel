import { dropIndexSchema } from "#shared/api/schemas/indexes";
import type { DropIndexResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: dropIndexSchema,
  failure: "Could not drop the index.",
  write: true,
  run: async ({ client, body }): Promise<DropIndexResult> => {
    await client.db(body.db).collection(body.collection).dropIndex(body.name);

    return { dropped: true };
  },
});
