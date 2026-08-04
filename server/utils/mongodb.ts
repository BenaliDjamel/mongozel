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
    // Client-wide CSOT budget so no operation can hang a request forever.
    // Individual operations may tighten it (the aggregate preview) or opt
    // out with timeoutMS: 0 (index builds).
    timeoutMS: 30_000,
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
