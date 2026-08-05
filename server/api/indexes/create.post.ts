import type { CreateIndexesOptions, IndexDirection } from "mongodb";
import { createIndexSchema } from "#shared/api/schemas/indexes";
import type { CreateIndexResult } from "#shared/api/types";
import type { IndexFieldType } from "#shared/utils/index-spec";

const DIRECTION_BY_TYPE: Record<IndexFieldType, IndexDirection> = {
  "1": 1,
  "-1": -1,
  text: "text",
  "2dsphere": "2dsphere",
  hashed: "hashed",
};

export default defineMongoHandler({
  schema: createIndexSchema,
  failure: "Could not create the index.",
  write: true,
  // createIndex waits for the build to finish; a long build on a big
  // collection is allowed to take long, so this operation opts out of the
  // client-level time budget below.
  run: async ({ client, body }): Promise<CreateIndexResult> => {
    const collection = client.db(body.db).collection(body.collection);

    // A Map keeps the authored field order even for numeric-looking names,
    // where a plain object would re-order — and field order is the index.
    const keySpecification = new Map<string, IndexDirection>(
      body.fields.map(({ field, type }) => [field, DIRECTION_BY_TYPE[type]]),
    );

    // Options are assigned only when set: the driver copies every present
    // option into the command, and `unique: undefined` is not `unique` absent.
    // timeoutMS: 0 disables the client-level budget for this one operation.
    const options: CreateIndexesOptions = { timeoutMS: 0 };

    if (body.name) options.name = body.name;
    if (body.unique) options.unique = true;
    if (body.sparse) options.sparse = true;
    if (body.expireAfterSeconds !== undefined) {
      options.expireAfterSeconds = body.expireAfterSeconds;
    }
    if (body.partialFilter) options.partialFilterExpression = body.partialFilter;

    const name = await collection.createIndex(keySpecification, options);

    return { name };
  },
});
