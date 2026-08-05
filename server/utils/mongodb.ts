import { MongoClient } from "mongodb";

interface CachedClient {
  clientPromise: Promise<MongoClient>;
  lastUsedAt: number;
}

// One pooled client per distinct connection string. The connection *promise*
// is cached (not the client) so concurrent first requests for the same URI
// share one connection attempt instead of racing to create their own clients.
//
// Keying by the raw URI is the sanctioned exception to the "never put the URI
// in cache keys" rule: this map exists only in server memory, and hashing the
// key here could collide two different clusters onto one client.
const cachedClients = new Map<string, CachedClient>();

export function getMongoClient(uri: string): Promise<MongoClient> {
  const cached = cachedClients.get(uri);

  if (cached) {
    cached.lastUsedAt = Date.now();
    return cached.clientPromise;
  }

  const clientPromise = new MongoClient(uri, {
    // Fail unreachable hosts in seconds instead of the driver's 30s default.
    serverSelectionTimeoutMS: 5_000,
    // Client-wide CSOT budget so no operation can hang a request forever.
    // Individual operations may tighten it (the aggregate preview) or opt
    // out with timeoutMS: 0 (index builds).
    timeoutMS: 30_000,
    // A GUI proxy serves a handful of concurrent requests per cluster; the
    // driver's default of 100 sockets per pool is far more than that needs.
    maxPoolSize: 10,
  })
    .connect()
    .catch((error) => {
      // A failed attempt must not stay cached, or this URI could never
      // connect again without a server restart.
      cachedClients.delete(uri);
      throw error;
    });

  cachedClients.set(uri, { clientPromise, lastUsedAt: Date.now() });

  return clientPromise;
}

/**
 * Evicts the pooled client for one connection string — what disconnecting from
 * a cluster does. Reports whether a client was open, so the caller can tell a
 * real disconnect from one the idle sweep already performed.
 *
 * The eviction is what matters and it is synchronous: the next request for this
 * URI connects anew. Closing the evicted pool then runs unawaited, because a
 * client still mid-handshake would otherwise hold the response for the whole
 * server-selection timeout.
 */
export function closeMongoClient(uri: string): boolean {
  const cached = cachedClients.get(uri);

  if (!cached) return false;

  cachedClients.delete(uri);
  void closeClientSilently(cached.clientPromise);

  return true;
}

/**
 * Evicts and closes every client not used since the threshold, so superseded
 * connection strings do not hold live pools (sockets plus monitor heartbeats)
 * until the process exits. Recently used entries are left alone — a request
 * handed that client may still be mid-operation.
 */
export function closeIdleMongoClients(idleThresholdMs: number): void {
  const now = Date.now();

  for (const [uri, cached] of cachedClients) {
    if (now - cached.lastUsedAt < idleThresholdMs) continue;

    cachedClients.delete(uri);
    void closeClientSilently(cached.clientPromise);
  }
}

/** Closes every cached client; called from the Nitro shutdown hook. */
export async function closeAllMongoClients(): Promise<void> {
  const clientPromises = [...cachedClients.values()].map(
    (cached) => cached.clientPromise,
  );

  cachedClients.clear();

  await Promise.all(clientPromises.map(closeClientSilently));
}

// Closing is best-effort cleanup: a promise that rejected never opened a pool,
// and a close failure leaves nothing actionable to surface.
async function closeClientSilently(
  clientPromise: Promise<MongoClient>,
): Promise<void> {
  try {
    const client = await clientPromise;

    await client.close();
  } catch {
    // Nothing to clean up.
  }
}
