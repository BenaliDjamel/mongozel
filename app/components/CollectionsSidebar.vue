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

const filter = ref("");
const normalizedFilter = computed(() => filter.value.trim().toLowerCase());

/** Databases with collections narrowed to the filter; empty databases hidden while filtering. */
const visible = computed(() => {
  if (!normalizedFilter.value) return props.databases;

  return props.databases
    .map((db) => ({
      ...db,
      collections: db.collections.filter((c) =>
        c.name.toLowerCase().includes(normalizedFilter.value),
      ),
    }))
    .filter((db) => db.collections.length > 0);
});

const expanded = ref<string[]>([]);

// Start with the selected database open (or the first one).
watch(
  () => props.selectedDb,
  (db) => {
    const initial = db ?? props.databases[0]?.name;
    if (initial && !expanded.value.includes(initial)) expanded.value.push(initial);
  },
  { immediate: true },
);

function isOpen(name: string): boolean {
  // While filtering, matches are always shown.
  return normalizedFilter.value ? true : expanded.value.includes(name);
}

function toggle(name: string) {
  const i = expanded.value.indexOf(name);

  if (i === -1) expanded.value.push(name);
  else expanded.value.splice(i, 1);
}
</script>

<template>
  <div>
    <UInput v-model="filter" size="sm" icon="i-lucide-search" placeholder="Filter collections…"
      :ui="{ base: 'font-mono' }" class="w-full" />

    <nav class="mt-3 space-y-0.5">
      <template v-for="db in visible" :key="db.name">
        <button type="button"
          class="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-highlighted hover:bg-elevated/60"
          @click="toggle(db.name)">
          <UIcon name="i-lucide-chevron-right"
            :class="['size-3.5 shrink-0 text-dimmed transition-transform', isOpen(db.name) && 'rotate-90']" />
          <span class="flex-1 truncate text-left">{{ db.name }}</span>
          <span class="text-xs text-dimmed">{{ db.collections.length }}</span>
        </button>

        <template v-if="isOpen(db.name)">
          <button v-for="col in db.collections" :key="col.name" type="button" :title="col.name" :class="[
            'flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2 pl-7 text-sm',
            db.name === selectedDb && col.name === selectedCollection
              ? 'bg-elevated font-medium text-highlighted'
              : 'text-muted hover:bg-elevated/60 hover:text-highlighted',
          ]" @click="emit('select', db.name, col.name)">
            <span class="truncate">{{ col.name }}</span>
            <span class="text-xs text-dimmed">{{ col.count.toLocaleString("en-US") }}</span>
          </button>
        </template>
      </template>

      <p v-if="visible.length === 0" class="px-2 py-4 text-sm text-dimmed">
        No collections match "{{ filter.trim() }}".
      </p>
    </nav>
  </div>
</template>
