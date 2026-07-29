<script setup lang="ts">
import type { SavedQuery } from "~/utils/saved-query";

const props = defineProps<{
  /** Current normalized query text; undefined while invalid or empty,
   * which disables saving. */
  query?: string;
}>();

const emit = defineEmits<{
  /** A saved query was picked; the query bar should load and run it. */
  apply: [text: string];
}>();

const { db, collection } = useCollectionContext();

const { findQueries, saveFindQuery, remove, clone } = useSavedQueries(
  () => db.value,
  () => collection.value,
);

const toast = useToast();

function save(name: string) {
  if (!props.query) return;

  const saved = saveFindQuery(name, props.query);

  toast.add({
    title: `Saved "${saved.name}"`,
    description: "Find it under My queries.",
    icon: "i-lucide-star",
    color: "success",
  });
}

function apply(entry: SavedQuery) {
  if (entry.kind !== "find") return;

  emit("apply", entry.text);
}
</script>

<template>
  <div class="flex items-start gap-2">
    <SaveQueryPopover label="Save this query under a name" submit-label="Save query" placeholder="Name this query"
      :disabled="!query" @save="save" />

    <SavedQueryList :entries="findQueries" icon="i-lucide-bookmark" label="Saved queries of this collection"
      :heading="`Saved queries — ${collection}`"
      empty-message="No saved queries yet. Write a query and press the star to keep it here." @run="apply"
      @clone="clone" @remove="remove" />
  </div>
</template>
