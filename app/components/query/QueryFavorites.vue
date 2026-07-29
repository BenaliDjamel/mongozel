<script setup lang="ts">
const props = defineProps<{
  db: string;
  collection: string;
  /** Current normalized query text; undefined while invalid or empty,
   * which disables saving. */
  query?: string;
}>();

const emit = defineEmits<{
  /** The user picked a favorite; the query bar should load and run it. */
  apply: [text: string];
}>();

const { favorites, save, remove, clone } = useFavoriteQueries(
  () => props.db,
  () => props.collection,
);

const toast = useToast();

// --- Saving ----------------------------------------------------------------

const saveOpen = ref(false);
const draftName = ref("");

watch(saveOpen, (isOpen) => {
  if (isOpen) draftName.value = "";
});

function saveCurrent() {
  if (!props.query || !draftName.value.trim()) return;

  const favorite = save(draftName.value, props.query);

  saveOpen.value = false;
  toast.add({
    title: `Saved "${favorite.name}"`,
    description: "Find it under favorite queries.",
    icon: "i-lucide-star",
    color: "success",
  });
}

// --- Browsing ----------------------------------------------------------------

const listOpen = ref(false);

function applyFavorite(text: string) {
  listOpen.value = false;
  emit("apply", text);
}
</script>

<template>
  <div class="flex items-start gap-2">
    <UPopover v-model:open="saveOpen">
      <UButton type="button" icon="i-lucide-star" color="neutral" variant="subtle"
        aria-label="Save query as favorite" title="Save this query as a favorite" :disabled="!query" />

      <template #content>
        <form class="w-64 space-y-2 p-3" @submit.prevent="saveCurrent">
          <UInput v-model="draftName" placeholder="Name this query" aria-label="Favorite query name" autofocus
            class="w-full" />
          <UButton type="submit" label="Save favorite" block :disabled="!draftName.trim()" />
        </form>
      </template>
    </UPopover>

    <UPopover v-model:open="listOpen">
      <UChip :show="favorites.length > 0" :text="favorites.length" size="3xl" color="neutral">
        <UButton type="button" icon="i-lucide-bookmark" color="neutral" variant="subtle"
          aria-label="Favorite queries" title="Favorite queries of this collection" />
      </UChip>

      <template #content>
        <div class="w-80 p-2">
          <p class="px-2 pt-1 pb-2 text-[10px] font-bold tracking-widest text-dimmed uppercase">
            Favorite queries — {{ collection }}
          </p>

          <p v-if="favorites.length === 0" class="px-2 pb-2 text-sm text-muted">
            No favorites yet. Write a query and press the star to keep it here.
          </p>

          <ul v-else class="max-h-80 space-y-0.5 overflow-y-auto">
            <li v-for="favorite in favorites" :key="favorite.id"
              class="group flex items-center gap-1 rounded-md px-1 hover:bg-elevated/60">
              <button type="button" class="min-w-0 flex-1 cursor-pointer py-1.5 text-left"
                :title="`Run ${favorite.name}`" @click="applyFavorite(favorite.text)">
                <span class="block truncate text-sm text-highlighted">{{ favorite.name }}</span>
                <span class="block truncate font-mono text-xs text-dimmed">{{ favorite.text }}</span>
              </button>

              <div class="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <UButton icon="i-lucide-copy-plus" size="xs" color="neutral" variant="ghost"
                  :aria-label="`Clone ${favorite.name}`" :title="`Clone ${favorite.name}`"
                  @click="void clone(favorite.id)" />
                <UButton icon="i-lucide-trash-2" size="xs" color="neutral" variant="ghost"
                  :aria-label="`Delete ${favorite.name}`" :title="`Delete ${favorite.name}`"
                  @click="remove(favorite.id)" />
              </div>
            </li>
          </ul>
        </div>
      </template>
    </UPopover>
  </div>
</template>
