/** A query filter the user starred for one collection. */
export interface FavoriteQuery {
  id: string;
  name: string;
  /** Normalized shell-syntax filter text, as the query bar runs it. */
  text: string;
  db: string;
  collection: string;
  savedAt: string;
}

const STATE_KEY = "favorite-queries";
const STORAGE_KEY = "mongozel:favorite-queries";

function isFavoriteQuery(value: unknown): value is FavoriteQuery {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.text === "string" &&
    typeof record.db === "string" &&
    typeof record.collection === "string" &&
    typeof record.savedAt === "string"
  );
}

/** Every favorite query across all collections, newest state first-hand:
 * the sidebar's "My queries" list reads this. Same store as
 * useFavoriteQueries, so saves and deletes reflect immediately. */
export function useAllFavoriteQueries() {
  const { items } = usePersistedList(STATE_KEY, STORAGE_KEY, isFavoriteQuery);

  return { favorites: items };
}

/**
 * Favorite queries of one collection, backed by a single cross-collection
 * store — starred filters survive reloads and reconnects. Render consumers
 * inside <ClientOnly>; the server render sees an empty list.
 */
export function useFavoriteQueries(db: () => string, collection: () => string) {
  const { items, persist } = usePersistedList(
    STATE_KEY,
    STORAGE_KEY,
    isFavoriteQuery,
  );

  const favorites = computed(() =>
    items.value.filter(
      (favorite) =>
        favorite.db === db() && favorite.collection === collection(),
    ),
  );

  function save(name: string, text: string): FavoriteQuery {
    const favorite: FavoriteQuery = {
      id: crypto.randomUUID(),
      name: name.trim(),
      text,
      db: db(),
      collection: collection(),
      savedAt: new Date().toISOString(),
    };

    items.value.push(favorite);
    persist();

    return favorite;
  }

  function remove(id: string) {
    const index = items.value.findIndex((favorite) => favorite.id === id);

    if (index === -1) return;

    items.value.splice(index, 1);
    persist();
  }

  /** Duplicate a favorite right after the original, ready to diverge. */
  function clone(id: string): FavoriteQuery | undefined {
    const index = items.value.findIndex((favorite) => favorite.id === id);
    const source = items.value[index];

    if (!source) return undefined;

    const copy: FavoriteQuery = {
      ...source,
      id: crypto.randomUUID(),
      name: `${source.name} (copy)`,
      savedAt: new Date().toISOString(),
    };

    items.value.splice(index + 1, 0, copy);
    persist();

    return copy;
  }

  return { favorites, save, remove, clone };
}
