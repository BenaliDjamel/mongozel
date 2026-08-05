/**
 * The connection-string field, shared by the home page's form and the
 * sidebar's New-connection dialog: validation, the explicit test, and the
 * connect that only saves a string once the cluster has answered.
 */
export function useConnectionLauncher() {
  const { save } = useConnections();
  const { testing, outcome: testOutcome, test, reset: resetTest, open } =
    useConnectionOpener();

  const uri = ref("");
  const uriError = ref<string>();

  // An edited string makes the previous verdict about a different cluster.
  watch(uri, resetTest);

  function reset() {
    uri.value = "";
    uriError.value = undefined;
    resetTest();
  }

  /**
   * The typed string in the form the server accepts (bare hosts gain their
   * scheme), or undefined with the reason left on the field.
   */
  function acceptUri(): string | undefined {
    uriError.value = undefined;

    if (!uri.value.trim()) {
      uriError.value = "Enter a connection string.";

      return undefined;
    }

    try {
      return parseConnectionUri(uri.value).uri;
    } catch (error) {
      uriError.value = error instanceof Error ? error.message : String(error);

      return undefined;
    }
  }

  /** Connect once and report back without saving or navigating anywhere. */
  async function testConnection() {
    const accepted = acceptUri();

    if (!accepted) return;

    await test(accepted);
  }

  /**
   * Save the typed connection string and open it, once the cluster answers.
   * A string that reaches nothing never becomes a recent connection: the
   * failure stays on the field's test result and the page stays put.
   */
  async function saveAndOpen(): Promise<boolean> {
    const accepted = acceptUri();

    if (!accepted) return false;

    await test(accepted);

    if (testOutcome.value?.status !== "reachable") return false;

    const result = save(accepted);

    if (!result.ok) {
      uriError.value = result.error;

      return false;
    }

    const { id } = result.connection;

    reset();
    await open(id);

    return true;
  }

  return {
    uri,
    uriError,
    testing,
    testOutcome,
    testConnection,
    saveAndOpen,
    reset,
  };
}
