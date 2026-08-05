/**
 * Whether this instance refuses write operations, read at request time so a
 * Docker `-e` flag works without a rebuild (same pattern as MONGOZEL_PASSWORD).
 * Any non-empty value enables it; empty or unset means writes are allowed.
 */
export function isInstanceReadOnly(): boolean {
  const configuredValue = process.env.MONGOZEL_READONLY?.trim() ?? "";

  return configuredValue !== "";
}
