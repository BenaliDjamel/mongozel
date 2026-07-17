<script setup lang="ts">
import type { DatabaseInfo } from "#shared/types/database";

const props = defineProps<{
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
            <li v-for="collection in database.collections" :key="collection.name">
              <button type="button" :title="collection.name"
                :aria-current="isSelected(database.name, collection.name) ? 'true' : undefined" :class="[
                  'flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2 pl-7 text-sm',
                  isSelected(database.name, collection.name)
                    ? 'bg-elevated font-medium text-highlighted'
                    : 'text-muted hover:bg-elevated/60 hover:text-highlighted',
                ]" @click="emit('select', database.name, collection.name)">
                <span class="truncate">{{ collection.name }}</span>
                <span class="text-xs text-dimmed">{{ formatNumber(collection.count) }}</span>
              </button>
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
