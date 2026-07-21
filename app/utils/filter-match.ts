export interface FilterMatchSegments {
  before: string;
  match: string;
  after: string;
}

/**
 * Split text around the first case-insensitive occurrence of the filter
 * query, so the match can be highlighted in place. An empty query or a miss
 * returns the whole text in `before` with an empty `match`.
 */
export function splitFilterMatch(
  text: string,
  query: string,
): FilterMatchSegments {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return { before: text, match: "", after: "" };

  const index = text.toLowerCase().indexOf(normalizedQuery);
  if (index === -1) return { before: text, match: "", after: "" };

  return {
    before: text.slice(0, index),
    match: text.slice(index, index + normalizedQuery.length),
    after: text.slice(index + normalizedQuery.length),
  };
}
