import type { CollectionInfo, DatabaseInfo } from "#shared/types/database";

export interface CollectionTab {
  db: string;
  collection: string;
}

export interface SelectedCollection {
  db: DatabaseInfo;
  collection: CollectionInfo;
}

/**
 * URL-driven collection selection and open tabs for one connection page.
 *
 * The ?db/?collection query is the source of truth: whatever collection it points at
 * is selected and gets a tab — covering sidebar clicks, refreshed pages and
 * shared links alike. Tabs live in useState keyed by connection id, so they
 * survive in-app navigation but not a full reload.
 */
export function useCollectionTabs(getDatabases: () => DatabaseInfo[]) {
  const route = useRoute();
  const router = useRouter();

  const selectedDb = computed(() => (route.query.db as string) || undefined);
  const selectedCollection = computed(
    () => (route.query.collection as string) || undefined,
  );

  /** The query selection resolved against real cluster contents, if it exists. */
  const selected = computed<SelectedCollection | undefined>(() => {
    const db = getDatabases().find(
      (database) => database.name === selectedDb.value,
    );
    const collection = db?.collections.find(
      (candidate) => candidate.name === selectedCollection.value,
    );

    return db && collection ? { db, collection } : undefined;
  });

  const tabs = useState<CollectionTab[]>(
    `connection-tabs:${route.params.id}`,
    () => [],
  );

  watch(
    selected,
    (current) => {
      if (!current) return;

      const tab = { db: current.db.name, collection: current.collection.name };

      if (!tabs.value.some((candidate) => isSameTab(candidate, tab))) {
        tabs.value.push(tab);
      }
    },
    { immediate: true },
  );

  function isSameTab(a: CollectionTab, b: CollectionTab): boolean {
    return a.db === b.db && a.collection === b.collection;
  }

  function isActive(tab: CollectionTab): boolean {
    return (
      tab.db === selectedDb.value && tab.collection === selectedCollection.value
    );
  }

  function openTab(db: string, collection: string) {
    router.replace({ query: { db, collection } });
  }

  function closeTab(tab: CollectionTab) {
    const index = tabs.value.findIndex((candidate) =>
      isSameTab(candidate, tab),
    );
    if (index === -1) return;

    const wasActive = isActive(tab);
    tabs.value.splice(index, 1);

    if (!wasActive) return;

    // Activate the right-hand neighbor, else the left one, else nothing.
    const next = tabs.value[index] ?? tabs.value[index - 1];

    if (next) openTab(next.db, next.collection);
    else router.replace({ query: {} });
  }

  return {
    selectedDb,
    selectedCollection,
    selected,
    tabs,
    isActive,
    openTab,
    closeTab,
  };
}
