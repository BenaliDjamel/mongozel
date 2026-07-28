/** 32-bit FNV-1a — tiny, stable, and spreads similar texts across values. */
export function fnv1aHash(text: string): number {
  let hash = 0x811c9dc5;

  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
}

/**
 * Deterministic palette slot for a name: the same text maps to the same
 * class across sessions and connections, with no stored state.
 */
export function identityColorClass(
  name: string,
  palette: readonly string[],
): string {
  return palette[fnv1aHash(name) % palette.length]!;
}
