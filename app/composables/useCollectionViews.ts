import type { CollectionTarget } from "~/utils/collection-target";

export type CollectionView = "documents" | "aggregations" | "indexes";

const DEFAULT_VIEW: CollectionView = "documents";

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
  function viewFor(target: MaybeRefOrGetter<CollectionTarget>) {
    return computed<CollectionView>({
      get: () => views.value[collectionTargetKey(toValue(target))] ?? DEFAULT_VIEW,
      set: (view) => {
        views.value[collectionTargetKey(toValue(target))] = view;
      },
    });
  }

  function setView(target: CollectionTarget, view: CollectionView) {
    views.value[collectionTargetKey(target)] = view;
  }

  return { viewFor, setView };
}
