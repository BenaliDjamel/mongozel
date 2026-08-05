/**
 * Opening a cluster's workspace. Every entry point that can show an error
 * checks the cluster first: a connection that does not answer reports on the
 * page you started from, instead of dropping you into an empty workspace.
 */
export function useConnectionOpener() {
  const { touch } = useConnections();
  const { testing, outcome, test, reset } = useConnectionTest();

  /**
   * Navigate without checking — for the workspace switcher, whose target page
   * reports its own connection failure and offers the retry.
   */
  async function open(id: string) {
    touch(id);

    await navigateTo(`/connections/${id}`);
  }

  /**
   * Open the workspace once the cluster answers. False leaves the reason in
   * `outcome` for the caller's surface to show.
   */
  async function openWhenReachable(id: string, uri: string): Promise<boolean> {
    await test(uri);

    if (outcome.value?.status !== "reachable") return false;

    await open(id);

    return true;
  }

  return { testing, outcome, test, reset, open, openWhenReachable };
}
