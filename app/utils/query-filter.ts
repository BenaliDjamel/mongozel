import { isFilterValid, parseFilter, toJSString } from "mongodb-query-parser";

/**
 * The query as the parser accepts it: trimmed, and wrapped in braces when the
 * user omitted them ('name: "x"' becomes '{ name: "x" }'). Returns undefined
 * when the query is invalid even with wrapping; empty input means "match all"
 * and normalizes to "".
 */
export function normalizeQueryFilter(rawQuery: string): string | undefined {
  const trimmed = rawQuery.trim();

  if (!trimmed) return "";
  if (parsesToFilterObject(trimmed)) return trimmed;

  const wrapped = `{ ${trimmed} }`;

  return parsesToFilterObject(wrapped) ? wrapped : undefined;
}

// isFilterValid returns the parsed value, and expressions like "42" parse
// fine without being filters — only an object can go to find().
function parsesToFilterObject(query: string): boolean {
  const parsed = isFilterValid(query);

  return parsed !== false && typeof parsed === "object" && parsed !== null;
}

/**
 * The query reformatted with shell-style indentation, as Compass displays
 * queries (one field per line, BSON constructors kept). Returns undefined
 * when the query is invalid; empty input stays empty.
 */
export function prettifyQueryFilter(rawQuery: string): string | undefined {
  const normalized = normalizeQueryFilter(rawQuery);

  if (!normalized) return normalized;

  return toJSString(parseFilter(normalized), 2);
}
