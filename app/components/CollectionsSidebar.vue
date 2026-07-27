<script setup lang="ts">
import type { CollectionInfo, DatabaseInfo } from "#shared/types/database";
import type { FavoriteQuery } from "~/composables/useFavoriteQueries";

const props = defineProps<{
  connectionId: string;
  connectionName: string;
  databases: DatabaseInfo[];
  selectedDb?: string;
  selectedCollection?: string;
}>();

const emit = defineEmits<{
  select: [db: string, collection: string];
  refresh: [];
}>();

const filterText = ref("");
const normalizedFilter = computed(() => filterText.value.trim().toLowerCase());

function clearFilter() {
  filterText.value = "";
}

const filterInput = useTemplateRef("filterInput");

// ⌘K jumps to the filter from anywhere on the page, as the input's hint promises.
defineShortcuts({
  meta_k: () => filterInput.value?.inputRef?.focus(),
});

/** Databases with collections narrowed to the filter; empty databases hidden while filtering. */
const filteredDatabases = computed(() => {
  if (!normalizedFilter.value) return props.databases;

  return props.databases
    .map((database) => ({
      ...database,
      collections: database.collections.filter((collection) =>
        collection.name.toLowerCase().includes(normalizedFilter.value),
      ),
    }))
    .filter((database) => database.collections.length > 0);
});

const {
  isFavorite: isPinned,
  toggle: togglePin,
  prune: prunePinned,
  favorites: pinnedCollections,
} = useFavoriteCollections(props.connectionId);

// An empty list here is the useFetch default, not real cluster contents —
// pruning against it would wipe every pinned collection.
watch(
  () => props.databases,
  (databases) => {
    if (databases.length > 0) prunePinned(databases);
  },
  { immediate: true },
);

const { favorites: allFavoriteQueries } = useAllFavoriteQueries();
const { send: sendQueryHandoff } = useQueryHandoff();

/**
 * Favorite queries whose collection exists in this cluster; ones saved on
 * another cluster stay hidden rather than leading nowhere. Hidden while
 * filtering, like the pinned rows.
 */
const favoriteQueryEntries = computed(() => {
  if (normalizedFilter.value) return [];

  return allFavoriteQueries.value.filter((favorite) =>
    props.databases.some(
      (database) =>
        database.name === favorite.db &&
        database.collections.some(
          (collection) => collection.name === favorite.collection,
        ),
    ),
  );
});

/** Queue the query for the collection's bar, then navigate to it. */
function runFavoriteQuery(favorite: FavoriteQuery) {
  sendQueryHandoff({
    db: favorite.db,
    collection: favorite.collection,
    text: favorite.text,
  });
  emit("select", favorite.db, favorite.collection);
}

/**
 * Pinned rows in the order they were pinned, resolved against live cluster
 * contents; stale ones (collection dropped since pinning) drop out silently.
 * Hidden while filtering — matches are already visible in their trees.
 */
const pinnedEntries = computed(() => {
  if (normalizedFilter.value) return [];

  const resolved: { db: string; collection: CollectionInfo }[] = [];

  for (const pin of pinnedCollections.value) {
    const database = props.databases.find(
      (candidate) => candidate.name === pin.db,
    );
    const collection = database?.collections.find(
      (candidate) => candidate.name === pin.collection,
    );

    if (collection) resolved.push({ db: pin.db, collection });
  }

  return resolved;
});

// Everything starts expanded; collapsing is the opt-in, per the redesign.
const collapsedDatabases = ref<string[]>([]);

function isDatabaseOpen(name: string): boolean {
  // While filtering, matches are always shown.
  return normalizedFilter.value
    ? true
    : !collapsedDatabases.value.includes(name);
}

function toggleDatabase(name: string) {
  const index = collapsedDatabases.value.indexOf(name);

  if (index === -1) collapsedDatabases.value.push(name);
  else collapsedDatabases.value.splice(index, 1);
}

const allDatabasesCollapsed = computed(
  () =>
    props.databases.length > 0 &&
    props.databases.every((database) =>
      collapsedDatabases.value.includes(database.name),
    ),
);

/** One press closes every database; once all are closed, it reopens them. */
function toggleAllDatabases() {
  collapsedDatabases.value = allDatabasesCollapsed.value
    ? []
    : props.databases.map((database) => database.name);
}

function isSelected(db: string, collection: string): boolean {
  return db === props.selectedDb && collection === props.selectedCollection;
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="flex items-center gap-2.5 px-3 pt-3">
      <span aria-hidden="true"
        class="flex size-7 shrink-0 items-center justify-center rounded-lg border border-accented bg-elevated font-mono text-[10px] font-bold text-primary">
        { }
      </span>

      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-sm font-semibold text-highlighted">{{ connectionName }}</span>
        <span class="flex items-center gap-1.5 text-xs text-dimmed">
          <span aria-hidden="true" class="size-1.5 rounded-full bg-success" />
          connected
        </span>
      </span>

      <!-- Filtering forces every database open, so the toggle pauses then. -->
      <UButton :icon="allDatabasesCollapsed ? 'i-lucide-chevrons-up-down' : 'i-lucide-chevrons-down-up'" size="xs"
        color="neutral" variant="ghost"
        :aria-label="allDatabasesCollapsed ? 'Expand all databases' : 'Collapse all databases'"
        :title="allDatabasesCollapsed ? 'Expand all databases' : 'Collapse all databases'"
        :disabled="databases.length === 0 || !!normalizedFilter" @click="toggleAllDatabases" />
      <UButton icon="i-lucide-refresh-cw" size="xs" color="neutral" variant="ghost" aria-label="Refresh databases"
        title="Refresh databases" @click="emit('refresh')" />
    </div>

    <UInput ref="filterInput" v-model="filterText" size="sm" icon="i-lucide-search" placeholder="Filter collections"
      aria-label="Filter collections" :ui="{ base: 'font-mono' }" class="mx-3 mt-2.5">
      <template #trailing>
        <UButton v-if="filterText" icon="i-lucide-x" size="xs" color="neutral" variant="link"
          aria-label="Clear filter" @click="clearFilter" />
        <template v-else>
          <UKbd value="meta" />
          <UKbd>K</UKbd>
        </template>
      </template>
    </UInput>

    <nav class="mt-1.5 min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="Databases and collections">
      <section v-if="pinnedEntries.length > 0" aria-label="Pinned collections">
        <p class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest text-dimmed uppercase">Pinned</p>

        <ul class="space-y-0.5">
          <SidebarCollectionRow v-for="entry in pinnedEntries" :key="`${entry.db}/${entry.collection.name}`"
            :db="entry.db" :name="entry.collection.name" :count="entry.collection.count"
            :active="isSelected(entry.db, entry.collection.name)" pinned show-database
            @select="emit('select', entry.db, entry.collection.name)"
            @toggle-pin="togglePin(entry.db, entry.collection.name)" />
        </ul>
      </section>

      <section v-if="favoriteQueryEntries.length > 0" aria-label="My queries">
        <p class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest text-dimmed uppercase">My queries</p>

        <ul class="space-y-0.5">
          <li v-for="favorite in favoriteQueryEntries" :key="favorite.id">
            <button type="button"
              :title="`Run ${favorite.name} on ${favorite.db}/${favorite.collection}`"
              class="flex w-full cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2 pl-3 text-sm text-toned hover:bg-elevated/60 hover:text-highlighted"
              @click="runFavoriteQuery(favorite)">
              <UIcon name="i-lucide-bookmark" class="size-3.5 shrink-0 text-dimmed" />
              <span class="min-w-0 flex-1 truncate text-left">{{ favorite.name }}</span>
              <span class="max-w-24 shrink-0 truncate font-mono text-[10px] text-dimmed">{{ favorite.collection }}</span>
            </button>
          </li>
        </ul>
      </section>

      <ul class="space-y-0.5">
        <li v-for="database in filteredDatabases" :key="database.name">
          <button type="button" :title="database.name" :aria-expanded="isDatabaseOpen(database.name)"
            class="mt-1.5 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold text-highlighted hover:bg-elevated/60"
            @click="toggleDatabase(database.name)">
            <UIcon name="i-lucide-chevron-right"
              :class="['size-3.5 shrink-0 text-dimmed transition-transform', isDatabaseOpen(database.name) && 'rotate-90']" />
            <UIcon name="i-lucide-database" class="size-3.5 shrink-0 text-dimmed" />
            <span class="truncate">{{ database.name }}</span>
            <span aria-hidden="true" :class="['size-1.5 shrink-0 rounded-full', databaseColor(database.name)]" />
            <span class="flex-1" />
            <span class="rounded-full border border-default bg-elevated/60 px-1.5 py-px font-mono text-[10px] text-dimmed">
              {{ database.collections.length }}
            </span>
          </button>

          <ul v-if="isDatabaseOpen(database.name)" class="space-y-0.5">
            <SidebarCollectionRow v-for="collection in database.collections" :key="collection.name"
              :db="database.name" :name="collection.name" :count="collection.count"
              :active="isSelected(database.name, collection.name)"
              :pinned="isPinned(database.name, collection.name)" indented :filter="normalizedFilter"
              @select="emit('select', database.name, collection.name)"
              @toggle-pin="togglePin(database.name, collection.name)" />
          </ul>
        </li>
      </ul>

      <!-- role="status" announces the empty result to screen readers as the filter is typed. -->
      <div v-if="normalizedFilter && filteredDatabases.length === 0" role="status" class="px-3 py-6 text-center">
        <p class="text-sm text-muted">No collections match "{{ filterText.trim() }}"</p>
        <UButton class="mt-2" size="xs" color="neutral" variant="outline" @click="clearFilter">
          Clear search
        </UButton>
      </div>
    </nav>
  </div>
</template>
