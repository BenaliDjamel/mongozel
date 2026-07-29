/**
 * Opening a cluster, from either entry point: the home page's list and form,
 * or the sidebar's connection switcher. Holds the connection-string field
 * with its validation error, so both places behave identically — a saved
 * connection string opens the workspace it belongs to.
 */
export function useConnectionLauncher() {
  const { save, touch } = useConnections();

  const uri = ref("");
  const uriError = ref<string>();

  function reset() {
    uri.value = "";
    uriError.value = undefined;
  }

  /** Mark a saved connection as just used and open its workspace. */
  async function open(id: string) {
    touch(id);

    await navigateTo(`/connections/${id}`);
  }

  /**
   * Save the typed connection string and open it. Leaves the error on the
   * field and stays put when the string does not parse; `save` already
   * timestamps the connection, so no extra touch is needed here.
   */
  async function saveAndOpen(): Promise<boolean> {
    uriError.value = undefined;

    if (!uri.value.trim()) {
      uriError.value = "Enter a connection string.";

      return false;
    }

    const result = save(uri.value);

    if (!result.ok) {
      uriError.value = result.error;

      return false;
    }

    const { id } = result.connection;

    reset();
    await navigateTo(`/connections/${id}`);

    return true;
  }

  return { uri, uriError, open, saveAndOpen, reset };
}
