<script setup lang="ts">
import type { DatabasesRequest } from "#shared/api/types";

const route = useRoute();
const { connections } = useConnections();

const connection = computed(() =>
  connections.value.find((candidate) => candidate.id === route.params.id),
);

// Cluster contents of the opened connection. Client-only: the URI lives in
// localStorage, so the server render can't know it. The empty-uri fallback
// only exists before `immediate` allows the first fetch.
const {
  data: databases,
  status: databasesStatus,
  error: databasesError,
  refresh: refreshDatabases,
} = await useFetch("/api/databases", {
  key: `databases:${route.params.id}`,
  method: "POST",
  body: computed(
    () => ({ uri: connection.value?.uri ?? "" }) satisfies DatabasesRequest,
  ),
  server: false,
  immediate: !!connection.value,
  default: () => [],
});

// Connections live in localStorage, so an unknown id (stale link, cleared
// storage) can only be detected on the client after the store self-loads.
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
  <ClientOnly>
    <div v-if="connection" class="flex h-screen flex-col">
      <header class="flex h-14 shrink-0 items-center gap-3 border-b border-default px-4">
        <NuxtLink to="/" title="Back to connections"
          class="flex size-8 items-center justify-center rounded-lg bg-sky-300 font-mono text-sm font-bold text-slate-900">
          { }
        </NuxtLink>

        <span class="font-semibold text-highlighted">{{ connection.name }}</span>

        <template v-if="selected">
          <span class="text-dimmed">/</span>
          <span class="font-mono text-sm text-muted">{{ selected.db.name }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3.5 text-dimmed" aria-hidden="true" />
          <span class="font-mono text-sm text-highlighted">{{ selected.collection.name }}</span>
        </template>

        <span class="flex-1" />

        <UBadge v-if="settings.readOnly" color="warning" variant="subtle" icon="i-lucide-lock">
          Read-only
        </UBadge>
        <SettingsModal />
      </header>

      <div class="flex min-h-0 flex-1">
        <aside :style="sidebarStyle" class="flex shrink-0 flex-col overflow-hidden border-r border-default">
          <!-- Outside the branches below: an unreachable cluster is exactly
               when switching connections matters most. -->
          <ConnectionSwitcher :connection-id="connection.id" class="shrink-0 px-2 pt-2" />

          <div v-if="databasesError" class="p-3">
            <UAlert color="error" variant="subtle" icon="i-lucide-plug-zap" title="Could not reach the cluster"
              :description="fetchErrorMessage(databasesError)" />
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
        </div>
      </div>
    </div>

    <template #fallback>
      <div role="status" aria-label="Loading connection" class="p-6">
        <USkeleton class="h-8 w-64 rounded-lg" />
        <div class="mt-6 flex gap-6">
          <USkeleton class="h-96 w-72 rounded-lg" />
          <USkeleton class="h-96 flex-1 rounded-lg" />
        </div>
      </div>
    </template>
  </ClientOnly>
</template>
