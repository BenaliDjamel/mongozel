import type { DisconnectRequest, DisconnectResult } from "#shared/api/types";
import type { SavedConnection } from "~/composables/useConnections";

/**
 * Closing an open cluster connection: the server drops its pooled client, the
 * tabs opened against it go with it, and the browser lands back on the
 * connection list. The connection stays saved — disconnecting is not removing.
 */
export function useConnectionDisconnect() {
  const toast = useToast();
  const { markDisconnected } = useConnections();

  const { pending, run: disconnect } = useApiMutation(
    async (connection: SavedConnection) => {
      const body: DisconnectRequest = { uri: connection.uri };

      await $fetch<DisconnectResult>("/api/connection-disconnect", {
        method: "POST",
        body,
      });

      // Remembered, not just navigated away from: a workspace URL for this
      // connection must stay closed until the user connects again.
      markDisconnected(connection.id);
      clearCollectionTabs(connection.id);

      toast.add({
        title: `Disconnected from ${connection.name}`,
        icon: "i-lucide-unplug",
        color: "neutral",
      });

      // Leaving is part of disconnecting: the workspace has nothing left to
      // show, and its databases fetch would reopen the pool that just closed.
      await navigateTo("/");
    },
    // No inline surface to hold a failure: the dropdown this runs from closes
    // on select, and a refused disconnect leaves the workspace open.
    { toastErrorTitle: "Could not disconnect" },
  );

  return { disconnecting: readonly(pending), disconnect };
}
