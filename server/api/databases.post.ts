import type { DatabaseInfo } from "#shared/types/database";

/** MongoDB's own databases, not part of the user's data. */
const SYSTEM_DBS = new Set(["admin", "local", "config"]);

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(async (event): Promise<DatabaseInfo[]> => {
  const body = await readBody(event).catch(() => null);
  const uri = typeof body?.uri === "string" ? body.uri.trim() : "";

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw createError({
      statusCode: 400,
      statusMessage:
        "Body must include a mongodb:// or mongodb+srv:// connection string as `uri`.",
    });
  }

  let client;
  try {
    client = await getMongoClient(uri);
  } catch (error) {
    throw createError({
      statusCode: 502,
      statusMessage: "Could not connect to the cluster.",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  const { databases } = await client
    .db()
    .admin()
    .listDatabases({ nameOnly: true });

  const result = await Promise.all(
    databases
      .filter((d) => !SYSTEM_DBS.has(d.name))
      .map(async ({ name }): Promise<DatabaseInfo> => {
        const db = client.db(name);
        const collections = await db
          .listCollections({}, { nameOnly: true })
          .toArray();

        const infos = await Promise.all(
          collections
            .filter((c) => !c.name.startsWith("system."))
            .map(async (c) => ({
              name: c.name,
              // Estimated (metadata-based) count: fast, and precision doesn't
              // matter for a sidebar badge. Views don't support it — show 0.
              count: await db
                .collection(c.name)
                .estimatedDocumentCount()
                .catch(() => 0),
            })),
        );

        infos.sort((a, b) => a.name.localeCompare(b.name));

        return { name, collections: infos };
      }),
  );

  result.sort((a, b) => a.name.localeCompare(b.name));

  return result;
});
