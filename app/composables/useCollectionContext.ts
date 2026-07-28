import type { ComputedRef, InjectionKey } from "vue";

/**
 * The connection and collection a subtree of the workspace operates on.
 * Reactive on purpose: one component instance serves all tabs, so the
 * values change without a remount.
 */
export interface CollectionContext {
  /** Saved connection id — stable and credential-free; use for cache keys. */
  connectionId: ComputedRef<string>;
  /** Full connection string, sent in POST bodies. May carry credentials —
   * never put it in a URL, cache key, or log. */
  uri: ComputedRef<string>;
  db: ComputedRef<string>;
  collection: ComputedRef<string>;
}

const collectionContextKey: InjectionKey<CollectionContext> =
  Symbol("collection-context");

export function provideCollectionContext(context: CollectionContext) {
  provide(collectionContextKey, context);
}

/** Throws when no ancestor provided the context: a component mounted
 * outside the connection workspace is a wiring bug, not a state. */
export function useCollectionContext(): CollectionContext {
  const context = inject(collectionContextKey);

  if (!context) {
    throw new Error(
      "useCollectionContext() has no provider — pages/connections/[id] provides it to the workspace tree.",
    );
  }

  return context;
}
