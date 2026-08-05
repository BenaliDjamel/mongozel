import { testConnectionSchema } from "#shared/api/schemas/connection";
import type { TestConnectionResult } from "#shared/api/types";

export default defineMongoHandler({
  schema: testConnectionSchema,
  failure: "Could not reach the cluster.",
  timeoutMessage: "The cluster did not answer in time.",
  run: async ({ client }): Promise<TestConnectionResult> => {
    const admin = client.db().admin();

    // The connection itself already succeeded by the time `run` starts; the
    // ping proves the server answers commands, not just the handshake.
    await admin.ping();

    // Same degradation as the databases listing: a locked-down cluster that
    // withholds buildInfo is still reachable.
    const serverVersion = await admin
      .buildInfo()
      .then((info) => String(info.version ?? ""))
      .catch(() => "");

    return { serverVersion };
  },
});
