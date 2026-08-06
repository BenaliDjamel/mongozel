import type { CollectionInfo, DatabaseInfo } from "#shared/api/types";
import type { CollectionTab } from "~/utils/collection-tabs";
import {
  activeTabWasClosed,
  findTabIndex,
  tabAfterClose,
  withPinToggled,
  withoutTab,
  withoutUnpinnedTabs,
} from "~/utils/collection-tabs";
import { firstQueryValue } from "~/utils/route-query";

export interface SelectedCollection {
  db: DatabaseInfo;
  collection: CollectionInfo;
}

/** The open tabs of one connection — the single owner of the state key. */
function connectionTabs(connectionId: string) {
  return useState<CollectionTab[]>(`connection-tabs:${connectionId}`, () => []);
}

/**
 * Drops every tab opened against a connection. Disconnecting ends the session
 * those tabs belong to; reconnecting starts from an empty strip rather than
 * from collections the cluster may no longer have.
 */
export function clearCollectionTabs(connectionId: string) {
  connectionTabs(connectionId).value = [];
}

/**
 * The one place that knows how a collection selection is written to the URL.
 * Everything that opens a collection — the sidebar, the tab strip, a followed
 * reference — goes through this, so the ?db/?collection contract has a single
 * owner.
 */
export function useCollectionNavigation() {
  const router = useRouter();

  function openCollection(db: string, collection: string) {
    router.replace({ query: { db, collection } });
  }

  return { openCollection };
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
  const { openCollection } = useCollectionNavigation();

  const selectedDb = computed(() => firstQueryValue(route.query.db));
  const selectedCollection = computed(() =>
    firstQueryValue(route.query.collection),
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

  const tabs = connectionTabs(String(route.params.id));

  watch(
    selected,
    (current) => {
      if (!current) return;

      const tab = {
        db: current.db.name,
        collection: current.collection.name,
        pinned: false,
      };

      if (findTabIndex(tabs.value, tab) === -1) tabs.value.push(tab);
    },
    { immediate: true },
  );

  function isActive(tab: CollectionTab): boolean {
    return (
      tab.db === selectedDb.value && tab.collection === selectedCollection.value
    );
  }

  function clearSelection() {
    router.replace({ query: {} });
  }

  function activate(tab: CollectionTab | undefined) {
    if (tab) openCollection(tab.db, tab.collection);
    else clearSelection();
  }

  function togglePin(tab: CollectionTab) {
    tabs.value = withPinToggled(tabs.value, tab);
  }

  function closeTab(tab: CollectionTab) {
    const index = findTabIndex(tabs.value, tab);
    if (index === -1) return;

    const wasActive = isActive(tab);
    tabs.value = withoutTab(tabs.value, tab);

    if (wasActive) activate(tabAfterClose(tabs.value, index));
  }

  /** Closes every unpinned tab; pinned ones stay open. */
  function closeAllTabs() {
    const activeTab = tabs.value.find(isActive);
    tabs.value = withoutUnpinnedTabs(tabs.value);

    if (activeTabWasClosed(tabs.value, activeTab)) activate(tabs.value[0]);
  }

  return {
    selectedDb,
    selectedCollection,
    selected,
    tabs,
    openTab: openCollection,
    togglePin,
    closeTab,
    closeAllTabs,
  };
}
