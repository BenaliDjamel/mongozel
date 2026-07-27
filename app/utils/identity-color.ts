/**
 * Deterministic palette slot for a name: the same text maps to the same
 * class across sessions and connections, with no stored state. FNV-1a —
 * tiny, stable, and spreads similar names across slots.
 */
export function identityColorClass(
  name: string,
  palette: readonly string[],
): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < name.length; index++) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return palette[(hash >>> 0) % palette.length]!;
}
