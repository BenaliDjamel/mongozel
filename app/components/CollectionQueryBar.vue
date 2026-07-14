<script setup lang="ts">
const props = defineProps<{
  /** Field paths of the collection, offered as autocomplete suggestions. */
  fieldPaths: string[];
}>();

const query = defineModel<string>({ required: true });

const emit = defineEmits<{
  find: [];
  reset: [];
}>();

// Forgiving validation: "name: 'x'" without braces counts as valid, because
// submitting normalizes it to "{ name: 'x' }".
const normalizedQuery = computed(() => normalizeQueryFilter(query.value));
const isValid = computed(() => normalizedQuery.value !== undefined);

const queryInput = useTemplateRef("queryInput");

/** Unique per instance, so several query bars never share option ids. */
const listboxId = useId();

function optionId(index: number): string {
  return `${listboxId}-option-${index}`;
}

const {
  suggestions,
  highlightedIndex,
  refreshSuggestions,
  closeSuggestions,
  acceptSuggestion,
  handleKeydown,
} = useQueryAutocomplete({
  query,
  fieldPaths: () => props.fieldPaths,
  input: () => queryInput.value?.inputRef ?? undefined,
});

// The input is rewritten to the normalized query, so what runs is what shows.
function submit() {
  const normalized = normalizedQuery.value;
  if (normalized === undefined) return;

  query.value = normalized;
  emit("find");
}
</script>

<template>
  <form role="search" aria-label="Filter documents" class="flex items-center gap-2" @submit.prevent="submit">
    <div class="relative flex-1">
      <UInput ref="queryInput" v-model="query" placeholder='{ field: "value" }' aria-label="Query filter"
        :color="isValid ? 'primary' : 'error'" :aria-invalid="!isValid" icon="i-lucide-braces"
        role="combobox" aria-autocomplete="list" :aria-controls="listboxId"
        :aria-expanded="suggestions.length > 0"
        :aria-activedescendant="suggestions.length ? optionId(highlightedIndex) : undefined"
        :ui="{ base: 'font-mono' }" class="w-full" @input="refreshSuggestions" @click="refreshSuggestions"
        @keydown="handleKeydown" @blur="closeSuggestions" />

      <ul v-if="suggestions.length" :id="listboxId" role="listbox" aria-label="Query suggestions"
        class="absolute top-full right-0 left-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-default bg-default py-1 shadow-lg">
        <li v-for="(suggestion, index) in suggestions" :id="optionId(index)" :key="suggestion.label"
          role="option" :aria-selected="index === highlightedIndex" :title="suggestion.description" :class="[
            'flex cursor-pointer items-center justify-between gap-4 px-3 py-1.5',
            index === highlightedIndex && 'bg-elevated',
          ]" @mousedown.prevent @click="acceptSuggestion(suggestion)" @mousemove="highlightedIndex = index">
          <span class="truncate font-mono text-xs text-highlighted">{{ suggestion.label }}</span>
          <span class="text-xs text-dimmed">{{ suggestion.kind }}</span>
        </li>
      </ul>
    </div>

    <UButton type="submit" label="Find" :disabled="!isValid" />
    <UButton type="button" label="Reset" color="neutral" variant="subtle" @click="emit('reset')" />
  </form>
</template>
