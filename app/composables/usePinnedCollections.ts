import type { DatabaseInfo } from "#shared/types/database";

/** A collection the user pinned, addressed by database and collection name. */
export interface PinnedCollection {
  db: string;
  collection: string;
}

// The pre-rename storage key ("favorites"), kept so existing pins survive.
const STORAGE_PREFIX = "mongozel:favorite-collections";

function isPinnedCollection(value: unknown): value is PinnedCollection {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return typeof record.db === "string" && typeof record.collection === "string";
}

/**
 * Pinned collections of one connection, persisted per connection id — pins
 * of one cluster never show up on another. The server render sees an empty
 * list, so render pins inside <ClientOnly>.
 */
export function usePinnedCollections(connectionId: string) {
  const { items: pinned, persist } = usePersistedList(
    `pinned-collections:${connectionId}`,
    `${STORAGE_PREFIX}:${connectionId}`,
    isPinnedCollection,
  );

  function isPinned(db: string, collection: string): boolean {
    return pinned.value.some(
      (entry) => entry.db === db && entry.collection === collection,
    );
  }

  function togglePin(db: string, collection: string) {
    const index = pinned.value.findIndex(
      (entry) => entry.db === db && entry.collection === collection,
    );

    if (index === -1) pinned.value.push({ db, collection });
    else pinned.value.splice(index, 1);

    persist();
  }

  /** Drop pins pointing at collections that no longer exist in the cluster. */
  function prune(databases: DatabaseInfo[]) {
    const existing = new Set(
      databases.flatMap((database) =>
        database.collections.map(
          (collection) => `${database.name}/${collection.name}`,
        ),
      ),
    );

    const kept = pinned.value.filter((entry) =>
      existing.has(`${entry.db}/${entry.collection}`),
    );

    if (kept.length !== pinned.value.length) {
      pinned.value = kept;
      persist();
    }
  }

  return { pinned, isPinned, togglePin, prune };
}
