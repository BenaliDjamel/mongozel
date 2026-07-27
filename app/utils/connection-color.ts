import { identityColorClass } from "./identity-color";

// Full class strings so the Tailwind compiler sees them.
const palette = [
  "bg-sky-400 ring-sky-400/20",
  "bg-emerald-400 ring-emerald-400/20",
  "bg-amber-400 ring-amber-400/20",
  "bg-rose-400 ring-rose-400/20",
  "bg-violet-400 ring-violet-400/20",
  "bg-cyan-400 ring-cyan-400/20",
  "bg-lime-400 ring-lime-400/20",
  "bg-orange-400 ring-orange-400/20",
];

/**
 * Deterministic identity-dot class for a connection: the same host always
 * maps to the same palette entry. Eight slots suffice — the host name
 * always accompanies the dot.
 */
export function connectionColor(host: string): string {
  return identityColorClass(host, palette);
}
