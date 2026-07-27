import type { DatabaseInfo } from "#shared/types/database";

/** A collection the user starred, addressed by database and collection name. */
export interface FavoriteCollection {
  db: string;
  collection: string;
}

const STORAGE_PREFIX = "mongozel:favorite-collections";

function isFavoriteCollection(value: unknown): value is FavoriteCollection {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return typeof record.db === "string" && typeof record.collection === "string";
}

/**
 * Starred collections of one connection, persisted per connection id —
 * favorites of one cluster never show up on another. The server render sees
 * an empty list, so render favorites inside <ClientOnly>.
 */
export function useFavoriteCollections(connectionId: string) {
  const { items: favorites, persist } = usePersistedList(
    `favorite-collections:${connectionId}`,
    `${STORAGE_PREFIX}:${connectionId}`,
    isFavoriteCollection,
  );

  function isFavorite(db: string, collection: string): boolean {
    return favorites.value.some(
      (favorite) => favorite.db === db && favorite.collection === collection,
    );
  }

  function toggle(db: string, collection: string) {
    const index = favorites.value.findIndex(
      (favorite) => favorite.db === db && favorite.collection === collection,
    );

    if (index === -1) favorites.value.push({ db, collection });
    else favorites.value.splice(index, 1);

    persist();
  }

  /** Drop favorites pointing at collections that no longer exist in the cluster. */
  function prune(databases: DatabaseInfo[]) {
    const existing = new Set(
      databases.flatMap((database) =>
        database.collections.map(
          (collection) => `${database.name}/${collection.name}`,
        ),
      ),
    );

    const kept = favorites.value.filter((favorite) =>
      existing.has(`${favorite.db}/${favorite.collection}`),
    );

    if (kept.length !== favorites.value.length) {
      favorites.value = kept;
      persist();
    }
  }

  return { favorites, isFavorite, toggle, prune };
}
