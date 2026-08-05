import { disconnectSchema } from "#shared/api/schemas/connection";
import type { DisconnectResult } from "#shared/api/types";

/**
 * Drops the pooled connection to a cluster, releasing its sockets and monitor
 * heartbeats instead of waiting for the idle sweep.
 *
 * Deliberately not a `defineMongoHandler`: that spine connects before running,
 * and opening a pool in order to close one is exactly what this must not do.
 * An unreachable cluster still disconnects.
 */
export default defineEventHandler(async (event): Promise<DisconnectResult> => {
  const { uri } = await readValidatedRequestBody(event, disconnectSchema);

  return { wasConnected: closeMongoClient(uri) };
});
