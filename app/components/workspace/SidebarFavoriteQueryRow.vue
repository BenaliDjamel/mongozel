<script setup lang="ts">
import type { FavoriteQuery } from "~/composables/useFavoriteQueries";

defineProps<{
  favorite: FavoriteQuery;
}>();

const emit = defineEmits<{
  run: [favorite: FavoriteQuery];
}>();
</script>

<template>
  <li>
    <button type="button"
      :title="`Run ${favorite.name} on ${favorite.db}/${favorite.collection}`"
      class="flex w-full cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2 pl-3 text-sm text-toned hover:bg-elevated/60 hover:text-highlighted"
      @click="emit('run', favorite)">
      <UIcon name="i-lucide-bookmark" class="size-3.5 shrink-0 text-dimmed" />
      <span class="min-w-0 flex-1 truncate text-left">{{ favorite.name }}</span>
      <span class="max-w-24 shrink-0 truncate font-mono text-[10px] text-dimmed">{{ favorite.collection }}</span>
    </button>
  </li>
</template>
