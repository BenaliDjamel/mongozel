import type { TestConnectionRequest } from "#shared/api/types";

/** What a finished test says about the cluster. */
export type ConnectionTestOutcome =
  | { status: "reachable"; serverVersion: string }
  | { status: "unreachable"; message: string };

/**
 * Dry-run connect for a connection string that is not saved yet: answers
 * whether the cluster is reachable with these credentials, without opening a
 * workspace. One test in flight at a time; the previous outcome is dropped
 * the moment a new one starts.
 */
export function useConnectionTest() {
  const outcome = ref<ConnectionTestOutcome>();

  const { pending, run } = useApiMutation(
    (uri: string) =>
      $fetch("/api/connection-test", {
        method: "POST",
        body: { uri } satisfies TestConnectionRequest,
      }),
    {
      onSuccess: ({ serverVersion }) => {
        outcome.value = { status: "reachable", serverVersion };
      },
      onError: (message) => {
        outcome.value = { status: "unreachable", message };
      },
    },
  );

  async function test(uri: string) {
    outcome.value = undefined;

    await run(uri);
  }

  function reset() {
    outcome.value = undefined;
  }

  return { testing: readonly(pending), outcome, test, reset };
}
