import type { CollectionTarget } from "~/utils/collection-target";

/** The query bar's full state for one collection. */
export interface CollectionQueryState {
  /** What the query bar shows; only becomes effective when Find runs. */
  queryText: string;
  projectText: string;
  sortText: string;
  /** The filter and options the current results were fetched with. */
  activeFilter: string;
  activeProject: string;
  activeSort: string;
}

export function emptyCollectionQueryState(): CollectionQueryState {
  return {
    queryText: "",
    projectText: "",
    sortText: "",
    activeFilter: "",
    activeProject: "",
    activeSort: "",
  };
}

/**
 * Per-collection query bar state, kept across tab switches: following a
 * reference or flipping between tabs must not wipe the query that was typed
 * or the results it produced. Keyed like useCollectionViews, so a closed
 * and reopened collection restores its last query too.
 */
export function useCollectionQueryState() {
  const states = useState<Record<string, CollectionQueryState>>(
    "collection-query-states",
    () => ({}),
  );

  /**
   * One collection's query state, following a live target; mutate its
   * properties directly. The entry materializes on first read (which
   * re-invalidates the computed once — it settles on the stored object),
   * so writes are plain property assignments with per-field reactivity.
   */
  function stateFor(target: MaybeRefOrGetter<CollectionTarget>) {
    return computed<CollectionQueryState>(() => {
      const stateKey = collectionTargetKey(toValue(target));

      return (states.value[stateKey] ??= emptyCollectionQueryState());
    });
  }

  return { stateFor };
}
