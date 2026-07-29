<script setup lang="ts">
import type { SavedQuery } from "~/utils/saved-query";

// The picker shared by the query bar and the pipeline editor: entries of one
// collection and one kind, each runnable, clonable or removable.
defineProps<{
  entries: SavedQuery[];
  icon: string;
  /** Accessible name and tooltip of the trigger. */
  label: string;
  /** Heading above the list. */
  heading: string;
  emptyMessage: string;
}>();

const emit = defineEmits<{
  run: [entry: SavedQuery];
  clone: [id: string];
  remove: [id: string];
}>();

const open = ref(false);

/** Names the list after its heading, instead of leaving it unlabeled. */
const headingId = useId();

function run(entry: SavedQuery) {
  open.value = false;
  emit("run", entry);
}
</script>

<template>
  <UPopover v-model:open="open">
    <UChip :show="entries.length > 0" :text="entries.length" size="3xl" color="neutral">
      <UButton type="button" :icon="icon" color="neutral" variant="subtle" :aria-label="label" :title="label" />
    </UChip>

    <template #content>
      <div class="w-80 p-2">
        <p :id="headingId" class="px-2 pt-1 pb-2 text-[10px] font-bold tracking-widest text-dimmed uppercase">
          {{ heading }}
        </p>

        <p v-if="entries.length === 0" class="px-2 pb-2 text-sm text-muted">
          {{ emptyMessage }}
        </p>

        <ul v-else :aria-labelledby="headingId" class="max-h-80 space-y-0.5 overflow-y-auto">
          <li v-for="entry in entries" :key="entry.id"
            class="group flex items-center gap-1 rounded-md px-1 hover:bg-elevated/60">
            <button type="button" class="min-w-0 flex-1 cursor-pointer py-1.5 text-left" :title="`Run ${entry.name}`"
              @click="run(entry)">
              <span class="block truncate text-sm text-highlighted">{{ entry.name }}</span>
              <span class="block truncate font-mono text-xs text-dimmed">{{ savedQueryPreview(entry) }}</span>
            </button>

            <div
              class="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <UButton icon="i-lucide-copy-plus" size="xs" color="neutral" variant="ghost"
                :aria-label="`Clone ${entry.name}`" :title="`Clone ${entry.name}`" @click="emit('clone', entry.id)" />
              <UButton icon="i-lucide-trash-2" size="xs" color="neutral" variant="ghost"
                :aria-label="`Delete ${entry.name}`" :title="`Delete ${entry.name}`" @click="emit('remove', entry.id)" />
            </div>
          </li>
        </ul>
      </div>
    </template>
  </UPopover>
</template>
