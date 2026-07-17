<script setup lang="ts">
defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
  view: "list" | "json";
}>();

// The expansion channel is provided per card, so the toggle reaches every
// node of this document and nothing outside it.
const { expandAll, collapseAll } = provideDocumentTreeExpansion();

const allExpanded = ref(false);

function toggleExpandAll() {
  if (allExpanded.value) collapseAll();
  else expandAll();

  allExpanded.value = !allExpanded.value;
}
</script>

<template>
  <article class="group relative rounded-lg border border-default bg-elevated/40">
    <!-- Floats over the first line; revealed on hover or focus, like the
         connection list's row action. The label names the action it will
         perform, so no aria-pressed. -->
    <UButton :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="xs"
      color="neutral" variant="subtle" :aria-label="allExpanded ? 'Collapse all fields' : 'Expand all fields'"
      :title="allExpanded ? 'Collapse all fields' : 'Expand all fields'"
      class="absolute top-2 right-2 z-10 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      @click="toggleExpandAll" />

    <DocumentJson v-if="view === 'json'" :document="document" />
    <DocumentFields v-else :document="document" />
  </article>
</template>
