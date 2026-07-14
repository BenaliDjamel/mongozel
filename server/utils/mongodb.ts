import { MongoClient } from "mongodb";

// One pooled client per distinct connection string. The connection *promise*
// is cached (not the client) so concurrent first requests for the same URI
// share one connection attempt instead of racing to create their own clients.
const clients = new Map<string, Promise<MongoClient>>();

export function getMongoClient(uri: string): Promise<MongoClient> {
  const cached = clients.get(uri);
  if (cached) return cached;

  const promise = new MongoClient(uri, {
    // Fail unreachable hosts in seconds instead of the driver's 30s default.
    serverSelectionTimeoutMS: 5_000,
  })
    .connect()
    .catch((error) => {
      // A failed attempt must not stay cached, or this URI could never
      // connect again without a server restart.
      clients.delete(uri);
      throw error;
    });

  clients.set(uri, promise);

  return promise;
}

/**
 * Validate the `uri` of a request body and connect with it.
 * Throws a 400 for a malformed URI and a 502 when the cluster is unreachable.
 */
export async function mongoClientFromBody(body: unknown): Promise<MongoClient> {
  const raw = (body as { uri?: unknown } | null)?.uri;
  const uri = typeof raw === "string" ? raw.trim() : "";

  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) {
    throw createError({
      statusCode: 400,
      statusMessage:
        "Body must include a mongodb:// or mongodb+srv:// connection string as `uri`.",
    });
  }

  try {
    return await getMongoClient(uri);
  } catch (error) {
    throw createError({
      statusCode: 502,
      statusMessage: "Could not connect to the cluster.",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
