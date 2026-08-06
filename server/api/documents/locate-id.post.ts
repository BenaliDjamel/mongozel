import { locateIdSchema } from "#shared/api/schemas/locate-id";
import type { LocateIdResult } from "#shared/api/types";

// Every probe is a point-read on the _id index — server time is negligible,
// so wall time is round trips. The fan-out here is flat (one findOne per
// collection), so it can run much wider than the nested listing in
// databases.post.ts while staying well under the driver's pool size. The
// timeout bounds a pathological collection; timeoutMS, not maxTimeMS — with
// CSOT on the client, the driver overwrites an explicit maxTimeMS when it
// sends the command.
const PROBE_TIMEOUT_MS = 5_000;
const PROBE_CONCURRENCY = 32;

export default defineMongoHandler({
  schema: locateIdSchema,
  failure: "Could not search the database for this id.",
  run: async ({ client, body }): Promise<LocateIdResult> => {
    const database = client.db(body.db);

    // authorizedCollections keeps the listing working for users who may
    // only read some collections — those are exactly the ones worth probing.
    const collectionInfos = await database
      .listCollections({}, { nameOnly: true, authorizedCollections: true })
      .toArray();

    // Views are excluded: a view has no _id index, so probing one is a full
    // scan — and a match would only restate its source collection's.
    const collectionNames = collectionInfos
      .filter((info) => info.type !== "view")
      .map((info) => info.name)
      .filter((name) => !name.startsWith("system."))
      .sort();

    const probeResults = await mapWithConcurrency(
      collectionNames,
      PROBE_CONCURRENCY,
      async (name) => {
        // One failing collection (permissions, timeout) must not sink the
        // whole lookup; it just reports no match.
        const match = await database
          .collection<{ _id: typeof body.objectId }>(name)
          .findOne(
            { _id: body.objectId },
            { projection: { _id: 1 }, timeoutMS: PROBE_TIMEOUT_MS },
          )
          .catch(() => null);

        return match ? name : undefined;
      },
    );

    return {
      collections: probeResults.filter((name) => name !== undefined),
    };
  },
});
