<script setup lang="ts">
import type { SavedQuery } from "~/utils/saved-query";

defineProps<{
  query: SavedQuery;
}>();

const emit = defineEmits<{
  run: [query: SavedQuery];
}>();

const KIND_ICON: Record<SavedQuery["kind"], string> = {
  find: "i-lucide-bookmark",
  aggregate: "i-lucide-workflow",
};

const KIND_NOUN: Record<SavedQuery["kind"], string> = {
  find: "query",
  aggregate: "pipeline",
};
</script>

<template>
  <li>
    <button type="button"
      :title="`Run the ${KIND_NOUN[query.kind]} ${query.name} on ${query.db}/${query.collection}`"
      class="flex w-full cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2 pl-3 text-sm text-toned hover:bg-elevated/60 hover:text-highlighted"
      @click="emit('run', query)">
      <UIcon :name="KIND_ICON[query.kind]" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate text-left">{{ query.name }}</span>
      <span class="max-w-24 shrink-0 truncate font-mono text-[10px] text-dimmed">{{ query.collection }}</span>
    </button>
  </li>
</template>
