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
 * class across sessions and connections, with no stored state. Eight slots
 * suffice — the name always accompanies the colored dot.
 */
function identityColorClass(name: string, palette: readonly string[]): string {
  return palette[fnv1aHash(name) % palette.length]!;
}

// Full class strings so the Tailwind compiler sees them.
const connectionPalette = [
  "bg-sky-400 ring-sky-400/20",
  "bg-emerald-400 ring-emerald-400/20",
  "bg-amber-400 ring-amber-400/20",
  "bg-rose-400 ring-rose-400/20",
  "bg-violet-400 ring-violet-400/20",
  "bg-cyan-400 ring-cyan-400/20",
  "bg-lime-400 ring-lime-400/20",
  "bg-orange-400 ring-orange-400/20",
];

/** Identity-dot class for a connection: the same host always maps to the
 * same palette entry. */
export function connectionColor(host: string): string {
  return identityColorClass(host, connectionPalette);
}

// One class per --color-db-identity-* token in main.css, in the validated
// slot order. Class names are written out literally so Tailwind sees them.
const databasePalette = [
  "bg-db-identity-1",
  "bg-db-identity-2",
  "bg-db-identity-3",
  "bg-db-identity-4",
  "bg-db-identity-5",
  "bg-db-identity-6",
  "bg-db-identity-7",
  "bg-db-identity-8",
];

/** Identity-dot class for a database. Clusters with more than eight
 * databases reuse slots. */
export function databaseColor(databaseName: string): string {
  return identityColorClass(databaseName, databasePalette);
}
