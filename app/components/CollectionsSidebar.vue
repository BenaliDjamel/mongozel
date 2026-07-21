<script setup lang="ts">
import type { CollectionInfo, DatabaseInfo } from "#shared/types/database";

const props = defineProps<{
  connectionId: string;
  databases: DatabaseInfo[];
  selectedDb?: string;
  selectedCollection?: string;
}>();

const emit = defineEmits<{
  select: [db: string, collection: string];
}>();

const filterText = ref("");
const normalizedFilter = computed(() => filterText.value.trim().toLowerCase());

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
  isFavorite,
  toggle: toggleFavorite,
  prune: pruneFavorites,
  favorites,
} = useFavoriteCollections(props.connectionId);

// An empty list here is the useFetch default, not real cluster contents —
// pruning against it would wipe every favorite.
watch(
  () => props.databases,
  (databases) => {
    if (databases.length > 0) pruneFavorites(databases);
  },
  { immediate: true },
);

/**
 * Favorites resolved against live cluster contents and narrowed to the
 * filter; stale ones (collection dropped since starring) drop out silently.
 */
const favoriteEntries = computed(() => {
  const resolved: { db: string; collection: CollectionInfo }[] = [];

  for (const favorite of favorites.value) {
    const database = props.databases.find(
      (candidate) => candidate.name === favorite.db,
    );
    const collection = database?.collections.find(
      (candidate) => candidate.name === favorite.collection,
    );

    if (!collection) continue;

    if (
      normalizedFilter.value &&
      !collection.name.toLowerCase().includes(normalizedFilter.value)
    ) {
      continue;
    }

    resolved.push({ db: favorite.db, collection });
  }

  return resolved.sort(
    (a, b) =>
      a.collection.name.localeCompare(b.collection.name) ||
      a.db.localeCompare(b.db),
  );
});

const favoritesExpanded = ref(true);

const expandedDatabases = ref<string[]>([]);

// Start with the selected database open (or the first one).
watch(
  () => props.selectedDb,
  (selected) => {
    const initial = selected ?? props.databases[0]?.name;

    if (initial && !expandedDatabases.value.includes(initial)) {
      expandedDatabases.value.push(initial);
    }
  },
  { immediate: true },
);

function isFavoritesOpen(): boolean {
  // While filtering, matches are always shown.
  return normalizedFilter.value ? true : favoritesExpanded.value;
}

function isDatabaseOpen(name: string): boolean {
  // While filtering, matches are always shown.
  return normalizedFilter.value ? true : expandedDatabases.value.includes(name);
}

function toggleDatabase(name: string) {
  const index = expandedDatabases.value.indexOf(name);

  if (index === -1) expandedDatabases.value.push(name);
  else expandedDatabases.value.splice(index, 1);
}

function isSelected(db: string, collection: string): boolean {
  return db === props.selectedDb && collection === props.selectedCollection;
}
</script>

<template>
  <div>
    <UInput v-model="filterText" size="sm" icon="i-lucide-search" placeholder="Filter collections…"
      aria-label="Filter collections" :ui="{ base: 'font-mono' }" class="w-full" />

    <nav class="mt-3" aria-label="Databases and collections">
      <section v-if="favoriteEntries.length > 0" class="mb-2">
        <button type="button" :aria-expanded="isFavoritesOpen()"
          class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-highlighted hover:bg-elevated/60"
          @click="favoritesExpanded = !favoritesExpanded">
          <UIcon name="i-lucide-chevron-right"
            :class="['size-3.5 shrink-0 text-dimmed transition-transform', isFavoritesOpen() && 'rotate-90']" />
          <UIcon name="i-lucide-star" class="size-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
          <span class="flex-1 truncate text-left">Favorites</span>
          <span class="text-xs text-dimmed">{{ favoriteEntries.length }}</span>
        </button>

        <ul v-if="isFavoritesOpen()" class="space-y-0.5" aria-label="Favorite collections">
          <li v-for="entry in favoriteEntries" :key="`${entry.db}/${entry.collection.name}`" class="group/row relative">
            <button type="button" :title="`${entry.db}.${entry.collection.name}`"
              :aria-current="isSelected(entry.db, entry.collection.name) ? 'true' : undefined" :class="[
                'flex w-full items-center gap-2 rounded-md py-1.5 pr-8 pl-7 text-sm',
                isSelected(entry.db, entry.collection.name)
                  ? 'bg-elevated font-medium text-highlighted'
                  : 'text-muted hover:bg-elevated/60 hover:text-highlighted',
              ]" @click="emit('select', entry.db, entry.collection.name)">
              <span class="truncate">{{ entry.collection.name }}</span>
              <span class="min-w-0 flex-1 truncate text-left text-xs text-dimmed">{{ entry.db }}</span>
              <span class="text-xs text-dimmed">{{ formatNumber(entry.collection.count) }}</span>
            </button>

            <UButton icon="i-lucide-star" size="xs" color="neutral" variant="ghost" aria-label="Remove from favorites"
              title="Remove from favorites"
              class="absolute top-1/2 right-1 -translate-y-1/2 text-amber-500 dark:text-amber-400"
              @click="toggleFavorite(entry.db, entry.collection.name)" />
          </li>
        </ul>
      </section>

      <ul class="space-y-0.5">
        <li v-for="database in filteredDatabases" :key="database.name">
          <button type="button" :aria-expanded="isDatabaseOpen(database.name)"
            class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-highlighted hover:bg-elevated/60"
            @click="toggleDatabase(database.name)">
            <UIcon name="i-lucide-chevron-right"
              :class="['size-3.5 shrink-0 text-dimmed transition-transform', isDatabaseOpen(database.name) && 'rotate-90']" />
            <span class="flex-1 truncate text-left">{{ database.name }}</span>
            <span class="text-xs text-dimmed">{{ database.collections.length }}</span>
          </button>

          <ul v-if="isDatabaseOpen(database.name)" class="space-y-0.5">
            <li v-for="collection in database.collections" :key="collection.name" class="group/row relative">
              <button type="button" :title="collection.name"
                :aria-current="isSelected(database.name, collection.name) ? 'true' : undefined" :class="[
                  'flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-8 pl-7 text-sm',
                  isSelected(database.name, collection.name)
                    ? 'bg-elevated font-medium text-highlighted'
                    : 'text-muted hover:bg-elevated/60 hover:text-highlighted',
                ]" @click="emit('select', database.name, collection.name)">
                <span class="truncate">{{ collection.name }}</span>
                <span class="text-xs text-dimmed">{{ formatNumber(collection.count) }}</span>
              </button>

              <UButton icon="i-lucide-star" size="xs" color="neutral" variant="ghost" :aria-label="isFavorite(database.name, collection.name)
                ? 'Remove from favorites'
                : 'Add to favorites'" :title="isFavorite(database.name, collection.name)
                  ? 'Remove from favorites'
                  : 'Add to favorites'" :class="[
                    'absolute top-1/2 right-1 -translate-y-1/2',
                    isFavorite(database.name, collection.name)
                      ? 'text-amber-500 dark:text-amber-400'
                      : 'opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100',
                  ]" @click="toggleFavorite(database.name, collection.name)" />
            </li>
          </ul>
        </li>
      </ul>

      <!-- role="status" announces the empty result to screen readers as the filter is typed. -->
      <p v-if="filteredDatabases.length === 0" role="status" class="px-2 py-4 text-sm text-dimmed">
        No collections match "{{ filterText.trim() }}".
      </p>
    </nav>
  </div>
</template>
