export type CollectionView = "documents" | "aggregations" | "indexes";

/** The collection a view selection belongs to. */
export interface CollectionViewTarget {
  connectionId: string;
  db: string;
  collection: string;
}

const DEFAULT_VIEW: CollectionView = "documents";

function targetKey(target: CollectionViewTarget): string {
  return `${target.connectionId}/${target.db}/${target.collection}`;
}

/**
 * Which view each open collection is showing — Documents, Aggregations or
 * Indexes. Kept per collection so opening another one starts on Documents
 * instead of inheriting the previous collection's tab, and coming back
 * restores what it was left on. The map is owned here so every consumer (the
 * page's tabs, the sidebar's saved-query handoff) agrees on one key and
 * default.
 */
export function useCollectionViews() {
  const views = useState<Record<string, CollectionView>>(
    "collection-views",
    () => ({}),
  );

  /** One collection's selected view, writable and following a live target. */
  function viewFor(target: MaybeRefOrGetter<CollectionViewTarget>) {
    return computed<CollectionView>({
      get: () => views.value[targetKey(toValue(target))] ?? DEFAULT_VIEW,
      set: (view) => {
        views.value[targetKey(toValue(target))] = view;
      },
    });
  }

  function setView(target: CollectionViewTarget, view: CollectionView) {
    views.value[targetKey(target)] = view;
  }

  return { viewFor, setView };
}
