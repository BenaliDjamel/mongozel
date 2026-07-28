export type CollectionView = "documents" | "aggregations";

/**
 * Which view of the open collection is showing — Documents or Aggregations.
 * A view preference like the documents' list/json mode: shared app-wide via
 * useState rather than reset per collection, and owned here so every
 * consumer (the page's tabs, the sidebar's favorite handoff) agrees on one
 * key and default.
 */
export function useCollectionView() {
  return useState<CollectionView>("collection-view", () => "documents");
}
