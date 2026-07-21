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
 * Starred collections of one connection, shared via useState and persisted
 * to localStorage per connection id — favorites of one cluster never show
 * up on another. Self-loads on the client; the server render sees an empty
 * list, so render favorites inside <ClientOnly>.
 */
export function useFavoriteCollections(connectionId: string) {
  const storageKey = `${STORAGE_PREFIX}:${connectionId}`;

  const favorites = useState<FavoriteCollection[]>(
    `favorite-collections:${connectionId}`,
    () => [],
  );
  const loaded = useState(
    `favorite-collections:${connectionId}:loaded`,
    () => false,
  );

  function persist() {
    if (!import.meta.client) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(favorites.value));
    } catch {
      // Storage unavailable (quota exceeded, private mode, cookies blocked) —
      // keep in-memory state only.
    }
  }

  function load() {
    let raw: string | null = null;

    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      // Storage unavailable — start with an empty in-memory list.
      return;
    }

    // Nothing stored yet — the list starts empty.
    if (raw === null) return;

    let valid: FavoriteCollection[] = [];
    let dirty = true; // assume corrupt until proven otherwise

    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        valid = parsed.filter(isFavoriteCollection);
        dirty = valid.length !== parsed.length;
      }
    } catch {
      // dirty stays true; fall through to an empty list
    }

    favorites.value = valid;
    if (dirty) persist(); // self-heal storage only when something was invalid
  }

  if (import.meta.client && !loaded.value) {
    loaded.value = true;
    load();
  }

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
