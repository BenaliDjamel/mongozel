import { identityColorClass } from "./identity-color";

// One class per --color-db-identity-* token in main.css, in the validated
// slot order. Class names are written out literally so Tailwind sees them.
const palette = [
  "bg-db-identity-1",
  "bg-db-identity-2",
  "bg-db-identity-3",
  "bg-db-identity-4",
  "bg-db-identity-5",
  "bg-db-identity-6",
  "bg-db-identity-7",
  "bg-db-identity-8",
];

/**
 * Deterministic identity-dot class for a database. Clusters with more than
 * eight databases reuse slots — acceptable because the database name always
 * accompanies the color.
 */
export function databaseColor(databaseName: string): string {
  return identityColorClass(databaseName, palette);
}
