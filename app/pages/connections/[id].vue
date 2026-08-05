<script setup lang="ts">
import type { DatabasesRequest } from "#shared/api/types";

const route = useRoute();
const { connections, touch } = useConnections();

const connection = computed(() =>
  connections.value.find((candidate) => candidate.id === route.params.id),
);

/** The user closed this connection and has not reopened it since. */
const disconnected = computed(() => connection.value?.disconnected === true);

// A string, not the connection object: cross-tab storage sync replaces the
// stored objects wholesale, and key/body deriving from the object would
// re-trigger the fetch on every remote write even when nothing relevant
// changed.
const connectionUri = computed(() => connection.value?.uri ?? "");

// Cluster contents of the opened connection. The URI lives in localStorage;
// the empty-uri fallback only exists before `immediate` allows the first
// fetch.
const {
  data: cluster,
  status: databasesStatus,
  error: databasesError,
  refresh: refreshDatabases,
} = await useFetch("/api/databases", {
  // connectionId + uri hash, like every other endpoint key: saving new
  // credentials under the same connection id must not serve the old
  // cluster listing from the payload cache.
  key: computed(
    () =>
      `databases:${route.params.id}:${fnv1aHash(connectionUri.value).toString(16)}`,
  ),
  method: "POST",
  body: computed(() => ({ uri: connectionUri.value }) satisfies DatabasesRequest),
  // lazy: navigating here must not wait on the cluster — an unreachable one
  // holds the request for the whole server-selection timeout, and the
  // Connecting footer state and sidebar skeletons should show meanwhile.
  lazy: true,
  immediate: !!connection.value,
  // A connection the user closed stays closed, however this page was reached
  // — a pasted collection URL, a bookmark, the back button — and whatever
  // would re-drive the fetch (a reactive refetch, a stray refresh). Only
  // connecting, which clears the flag, reopens the cluster.
  enabled: () => !disconnected.value,
  default: () => ({ serverVersion: "", databases: [] }),
});

/**
 * What the workspace may show. A closed connection has no contents even when
 * the previous listing is still in the payload cache — otherwise returning to
 * a collection URL in the same session would resolve it against stale
 * databases and the collection's own fetches would reopen the cluster.
 */
const clusterInfo = computed(() =>
  disconnected.value ? { serverVersion: "", databases: [] } : cluster.value,
);

const databases = computed(() => clusterInfo.value.databases);

// Connecting is manual: nothing re-drives the fetch after a failed connect,
// and a cluster that refused or timed out is usually back after an action
// taken elsewhere (starting mongod, fixing the network, whitelisting an IP).
const connecting = computed(() => databasesStatus.value === "pending");

/** The Connect on a closed connection and the Retry after a failed attempt:
 * both mean "reach the cluster now". */
function connect() {
  if (!connection.value) return;

  // Clearing the disconnect is what starts the fetch, through the watcher
  // below — so reopening this connection from the switcher connects too.
  if (disconnected.value) touch(connection.value.id);
  else refreshDatabases();
}

watch(disconnected, (isDisconnected, wasDisconnected) => {
  // A disconnect arriving from another tab (cross-tab storage sync) ends this
  // workspace's session too — its tab strip goes with it, as it would have
  // had the disconnect happened here.
  if (isDisconnected) clearCollectionTabs(String(route.params.id));
  else if (wasDisconnected) refreshDatabases();
});

/** Health for the status bar and the sidebar switcher: what the databases
 * fetch actually reports, not a hardcoded green — an unreachable cluster
 * must not show as connected. */
const connectionHealth = computed(() => {
  // Closed on purpose — the one state that is not about what the cluster did.
  if (disconnected.value) {
    return { dotClass: "bg-ink-600", label: "Disconnected" };
  }

  // Status before error: a retry keeps the previous failure until it resolves,
  // and an in-flight attempt must not still read as "Unreachable".
  if (databasesStatus.value !== "success" && databasesStatus.value !== "error") {
    return { dotClass: "bg-ink-600 animate-pulse", label: "Connecting" };
  }

  if (databasesError.value) {
    return { dotClass: "bg-error", label: "Unreachable" };
  }

  return { dotClass: "bg-success", label: "Connected" };
});

// Connections live in localStorage, so the id can be unknown from the start
// (a stale link, cleared storage) or become unknown while the workspace is
// open, when another tab removes the connection (cross-tab storage sync).
// The immediate run is deferred to mounted so it never navigates mid-setup.
onMounted(() => {
  watch(
    connection,
    (current) => {
      if (!current) navigateTo("/", { replace: true });
    },
    { immediate: true },
  );
});

useHead({
  title: computed(() =>
    connection.value ? `${connection.value.name} — Mongozel` : "Mongozel",
  ),
});

const {
  selectedDb,
  selectedCollection,
  selected,
  tabs,
  openTab,
  togglePin,
  closeTab,
  closeAllTabs,
} = useCollectionTabs(() => databases.value);

/** Names what connecting will open: the URL's collection outlives a
 * disconnect, so a deep link still resolves once the cluster answers. */
const disconnectedDescription = computed(() => {
  const target = selectedCollection.value
    ? `${selectedDb.value}.${selectedCollection.value}`
    : "its collections";

  return `Connect to ${connection.value?.name} to browse ${target}.`;
});

// The workspace subtree reads its target from this context instead of a
// uri/db/collection prop chain. Components under it only render while a
// connection and collection are selected, so the fallbacks never surface.
provideCollectionContext({
  connectionId: computed(() => connection.value?.id ?? ""),
  uri: computed(() => connection.value?.uri ?? ""),
  db: computed(() => selected.value?.db.name ?? ""),
  collection: computed(() => selected.value?.collection.name ?? ""),
});

const { settings } = useSettings();

// Each open collection keeps its own Documents/Aggregations tab.
const collectionView = useCollectionViews().viewFor(() => ({
  connectionId: connection.value?.id ?? "",
  db: selected.value?.db.name ?? "",
  collection: selected.value?.collection.name ?? "",
}));

const { style: sidebarStyle, separatorProps: sidebarSeparatorProps } =
  useResizablePanel({
    storageKey: "mongozel:sidebar-width",
    min: 200,
    max: 600,
    defaultWidth: 288, // matches the previous fixed w-72
  });
</script>

<template>
  <div v-if="connection" class="flex h-screen flex-col">
    <header class="flex h-13 shrink-0 items-center gap-3 border-b border-muted bg-chrome px-3.5">
      <NuxtLink to="/" aria-label="Back to connections" title="Back to connections" class="flex">
        <BrandChip class="size-7.5" />
      </NuxtLink>

      <span class="font-semibold text-highlighted">{{ connection.name }}</span>

      <template v-if="selected">
        <span class="text-dimmed">/</span>
        <span class="font-mono text-sm text-muted">{{ selected.db.name }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 text-dimmed" aria-hidden="true" />
        <span class="font-mono text-sm text-highlighted">{{ selected.collection.name }}</span>
      </template>

      <span class="flex-1" />

      <SettingsModal />
    </header>

    <div class="flex min-h-0 flex-1">
      <aside :style="sidebarStyle" class="flex shrink-0 flex-col overflow-hidden border-r border-muted bg-rail">
        <!-- Outside the branches below: an unreachable cluster is exactly
             when switching connections matters most. -->
        <ConnectionSwitcher :connection-id="connection.id" :health="connectionHealth" class="shrink-0 px-2 pt-2" />

        <!-- Says why the collection list is empty; the Connect that fixes it is
             the single call to action in the panel. -->
        <div v-if="disconnected" class="p-3">
          <UAlert color="neutral" variant="subtle" icon="i-lucide-unplug" title="Disconnected"
            description="This connection is closed, so its databases are not listed." />
        </div>
        <!-- Stays put while a retry runs — the button's spinner is the
             progress signal, and swapping in skeletons would unmount it. -->
        <div v-else-if="databasesError" class="p-3">
          <UAlert color="error" variant="subtle" icon="i-lucide-plug-zap" title="Could not reach the cluster"
            :description="fetchErrorMessage(databasesError)"
            :ui="{ actions: 'mt-2.5' }">
            <template #actions>
              <UButton color="error" variant="soft" size="xs" icon="i-lucide-rotate-cw" label="Retry"
                :loading="connecting" @click="connect" />
            </template>
          </UAlert>
        </div>
        <div v-else-if="databasesStatus === 'pending'" role="status" aria-label="Loading collections"
          class="space-y-2 p-3">
          <USkeleton v-for="i in 8" :key="i" class="h-7 w-full rounded-md" />
        </div>
        <CollectionsSidebar v-else class="min-h-0 flex-1" :connection-id="connection.id" :databases="databases"
          :selected-db="selectedDb" :selected-collection="selectedCollection" @select="openTab"
          @refresh="refreshDatabases()" />
      </aside>

      <div v-bind="sidebarSeparatorProps" aria-label="Resize sidebar" title="Drag to resize — double-click to reset"
        class="relative z-10 -ml-1 w-1 shrink-0 cursor-col-resize transition-colors hover:bg-primary/50 focus-visible:bg-primary/50 focus-visible:outline-none" />

      <div class="flex min-w-0 flex-1 flex-col">
        <CollectionTabs :tabs="tabs" :selected-db="selectedDb" :selected-collection="selectedCollection"
          panel-id="collection-panel" @select="openTab($event.db, $event.collection)" @toggle-pin="togglePin"
          @close="closeTab" @close-all="closeAllTabs" />

        <!-- tabindex="-1": closing the last tab hands the panel focus. -->
        <main id="collection-panel" tabindex="-1" :role="tabs.length ? 'tabpanel' : undefined"
          :aria-label="selected ? selected.collection.name : 'No collection selected'"
          class="min-w-0 flex-1 overflow-y-auto p-6 focus:outline-none">
          <template v-if="selected">
            <div class="flex items-center gap-3">
              <h1 class="text-xl font-bold text-highlighted">
                {{ selected.collection.name }}
              </h1>
              <UBadge color="neutral" variant="subtle" class="font-mono">
                {{ formatNumber(selected.collection.count) }} documents
              </UBadge>
            </div>

            <CollectionViewTabs v-model="collectionView" class="mt-6">
              <template #documents>
                <CollectionDocuments />
              </template>

              <template #aggregations>
                <CollectionAggregations :document-count="selected.collection.count"
                  :active="collectionView === 'aggregations'" />
              </template>

              <template #indexes>
                <CollectionIndexes />
              </template>
            </CollectionViewTabs>
          </template>

          <div v-else class="flex h-full items-center justify-center">
            <EmptyState v-if="disconnected" icon="i-lucide-unplug" title="Disconnected"
              :description="disconnectedDescription">
              <UButton icon="i-lucide-plug" label="Connect" :loading="connecting" @click="connect" />
            </EmptyState>

            <EmptyState v-else icon="i-lucide-folder-tree" title="No collection selected"
              description="Pick a collection from the sidebar to browse it." />
          </div>
        </main>

        <footer
          class="flex h-7 shrink-0 items-center gap-4 border-t border-muted bg-rail px-3.5 font-mono text-[11.5px] text-muted">
          <span class="flex items-center gap-1.5">
            <span aria-hidden="true" :class="['size-1.5 rounded-full', connectionHealth.dotClass]" />
            <span class="sr-only">{{ connectionHealth.label }} —</span>
            {{ connection.host }}
          </span>
          <span v-if="clusterInfo.serverVersion">MongoDB {{ clusterInfo.serverVersion }}</span>

          <span class="flex-1" />

          <ReadOnlyBadge v-if="settings.readOnly" variant="plain" />
          <span v-if="selected">{{ selected.db.name }}.{{ selected.collection.name }}</span>
        </footer>
      </div>
    </div>
  </div>
</template>
