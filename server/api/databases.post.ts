import type { DatabaseInfo } from "#shared/types/database";

/** MongoDB's own databases, not part of the user's data. */
const SYSTEM_DBS = new Set(["admin", "local", "config"]);

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DatabaseInfo[]> => {
  const client = await mongoClientFromBody(await readBody(event).catch(() => null));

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
});
