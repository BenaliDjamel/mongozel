<script setup lang="ts">
import type { DatabasesRequest } from "#shared/api/types";

const route = useRoute();
const { connections } = useConnections();

const connection = computed(() =>
  connections.value.find((candidate) => candidate.id === route.params.id),
);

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
      `databases:${route.params.id}:${fnv1aHash(connection.value?.uri ?? "").toString(16)}`,
  ),
  method: "POST",
  body: computed(
    () => ({ uri: connection.value?.uri ?? "" }) satisfies DatabasesRequest,
  ),
  // lazy: navigating here must not wait on the cluster — an unreachable one
  // holds the request for the whole server-selection timeout, and the
  // Connecting footer state and sidebar skeletons should show meanwhile.
  lazy: true,
  immediate: !!connection.value,
  default: () => ({ serverVersion: "", databases: [] }),
});

const databases = computed(() => cluster.value.databases);

// Reconnecting is manual: nothing re-drives the fetch after a failed connect,
// and a cluster that refused or timed out is usually back after an action
// taken elsewhere (starting mongod, fixing the network, whitelisting an IP).
const reconnecting = ref(false);

async function reconnect() {
  reconnecting.value = true;

  try {
    await refreshDatabases();
  } finally {
    reconnecting.value = false;
  }
}

/** Health for the status bar and the sidebar switcher: what the databases
 * fetch actually reports, not a hardcoded green — an unreachable cluster
 * must not show as connected. */
const connectionHealth = computed(() => {
  // Status before error: a retry keeps the previous failure until it resolves,
  // and an in-flight attempt must not still read as "Disconnected".
  if (databasesStatus.value !== "success" && databasesStatus.value !== "error") {
    return { dotClass: "bg-ink-600 animate-pulse", label: "Connecting" };
  }

  if (databasesError.value) {
    return { dotClass: "bg-error", label: "Disconnected" };
  }

  return { dotClass: "bg-success", label: "Connected" };
});

// Connections live in localStorage, so an unknown id (stale link, cleared
// storage) is only detectable after the store self-loads.
onMounted(() => {
  if (!connection.value) navigateTo("/", { replace: true });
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

        <!-- Stays put while a retry runs — the button's spinner is the
             progress signal, and swapping in skeletons would unmount it. -->
        <div v-if="databasesError" class="p-3">
          <UAlert color="error" variant="subtle" icon="i-lucide-plug-zap" title="Could not reach the cluster"
            :description="fetchErrorMessage(databasesError)"
            :ui="{ actions: 'mt-2.5' }">
            <template #actions>
              <UButton color="error" variant="soft" size="xs" icon="i-lucide-rotate-cw" label="Retry"
                :loading="reconnecting" @click="reconnect" />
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
            <EmptyState icon="i-lucide-folder-tree" title="No collection selected"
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
          <span v-if="cluster.serverVersion">MongoDB {{ cluster.serverVersion }}</span>

          <span class="flex-1" />

          <ReadOnlyBadge v-if="settings.readOnly" variant="plain" />
          <span v-if="selected">{{ selected.db.name }}.{{ selected.collection.name }}</span>
        </footer>
      </div>
    </div>
  </div>
</template>
