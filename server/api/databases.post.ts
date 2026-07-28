import { databasesRequestSchema } from "#shared/api/schemas/databases";
import type { DatabaseInfo } from "#shared/types/database";

/** MongoDB's own databases, not part of the user's data. */
const SYSTEM_DBS = new Set(["admin", "local", "config"]);

export default defineMongoHandler({
  schema: databasesRequestSchema,
  failure: "Could not list the databases.",
  run: async ({ client }): Promise<DatabaseInfo[]> => {
    const { databases } = await client
      .db()
      .admin()
      .listDatabases({ nameOnly: true });

    const databaseInfos = await Promise.all(
      databases
        .filter((database) => !SYSTEM_DBS.has(database.name))
        .map(async ({ name }): Promise<DatabaseInfo> => {
          const db = client.db(name);

          const collections = await db
            .listCollections({}, { nameOnly: true })
            .toArray();

          const collectionInfos = await Promise.all(
            collections
              .filter((collection) => !collection.name.startsWith("system."))
              .map(async (collection) => ({
                name: collection.name,
                // Estimated (metadata-based) count: fast, and precision doesn't
                // matter for a sidebar badge. Views don't support it — show 0.
                count: await db
                  .collection(collection.name)
                  .estimatedDocumentCount()
                  .catch(() => 0),
              })),
          );

          collectionInfos.sort((a, b) => a.name.localeCompare(b.name));

          return { name, collections: collectionInfos };
        }),
    );

    databaseInfos.sort((a, b) => a.name.localeCompare(b.name));

    return databaseInfos;
  },
});
