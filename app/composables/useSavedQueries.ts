import type {
  SavedAggregation,
  SavedAggregationStage,
  SavedFindQuery,
  SavedQuery,
} from "~/utils/saved-query";

const STATE_KEY = "saved-queries";
// The pre-rename storage key, kept so entries saved before aggregations
// joined the store survive.
const STORAGE_KEY = "mongozel:favorite-queries";

/** Every saved query across all collections: the sidebar's "My queries" list
 * reads this. Same store as useSavedQueries, so saves and deletes reflect
 * immediately. */
export function useAllSavedQueries() {
  const { items } = usePersistedList(
    STATE_KEY,
    STORAGE_KEY,
    isSavedQuery,
    migrateSavedQuery,
  );

  return { savedQueries: items };
}

/**
 * Saved queries of one collection, backed by a single cross-collection
 * store — saved filters and pipelines survive reloads and reconnects.
 * Render consumers inside <ClientOnly>; the server render sees an empty list.
 */
export function useSavedQueries(db: () => string, collection: () => string) {
  const { items, persist } = usePersistedList(
    STATE_KEY,
    STORAGE_KEY,
    isSavedQuery,
    migrateSavedQuery,
  );

  const forCollection = computed(() =>
    items.value.filter(
      (query) => query.db === db() && query.collection === collection(),
    ),
  );

  const findQueries = computed(() =>
    forCollection.value.filter((query) => query.kind === "find"),
  );

  const aggregations = computed(() =>
    forCollection.value.filter((query) => query.kind === "aggregate"),
  );

  /** Fresh id, trimmed name and save time: what every new entry starts with. */
  function newEntryFields(name: string) {
    return {
      id: crypto.randomUUID(),
      name: name.trim(),
      savedAt: new Date().toISOString(),
    };
  }

  function target() {
    return { db: db(), collection: collection() };
  }

  function saveFindQuery(name: string, text: string): SavedFindQuery {
    const query: SavedFindQuery = {
      ...newEntryFields(name),
      ...target(),
      kind: "find",
      text,
    };

    items.value.push(query);
    persist();

    return query;
  }

  function saveAggregation(
    name: string,
    stages: SavedAggregationStage[],
  ): SavedAggregation {
    const query: SavedAggregation = {
      ...newEntryFields(name),
      ...target(),
      kind: "aggregate",
      // Detached from the editor's stages, which keep being edited after this.
      stages: stages.map((stage) => ({ ...stage })),
    };

    items.value.push(query);
    persist();

    return query;
  }

  function remove(id: string) {
    const index = items.value.findIndex((query) => query.id === id);

    if (index === -1) return;

    items.value.splice(index, 1);
    persist();
  }

  /** Duplicate an entry right after the original, ready to diverge. */
  function clone(id: string) {
    const index = items.value.findIndex((query) => query.id === id);
    const source = items.value[index];

    if (!source) return;

    const renamed = newEntryFields(`${source.name} (copy)`);

    const copy: SavedQuery =
      source.kind === "find"
        ? { ...source, ...renamed }
        : {
            ...source,
            ...renamed,
            stages: source.stages.map((stage) => ({ ...stage })),
          };

    items.value.splice(index + 1, 0, copy);
    persist();
  }

  return {
    findQueries,
    aggregations,
    saveFindQuery,
    saveAggregation,
    remove,
    clone,
  };
}
