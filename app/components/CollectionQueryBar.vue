<script setup lang="ts">
import type { QueryField } from "~/utils/query-shortcuts";

const props = defineProps<{
  /**
   * Known fields of the collection, with a sample value each: they feed
   * the autocomplete suggestions and the field picker.
   */
  fields: QueryField[];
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
  fieldPaths: () => props.fields.map((field) => field.path),
  input: () => queryInput.value?.textareaRef ?? undefined,
});

/**
 * Puts a `field: value` clause into the query with the value placeholder
 * selected, so picking a field leaves only the value to type.
 */
async function insertField(field: QueryField) {
  const inserted = insertQueryClause(query.value, field);

  query.value = inserted.query;
  closeSuggestions();

  await nextTick();
  const textarea = queryInput.value?.textareaRef;
  if (!textarea) return;

  textarea.focus();
  textarea.setSelectionRange(inserted.selectionStart, inserted.selectionEnd);
}

// The input is rewritten to the normalized query, so what runs is what shows.
function submit() {
  const normalized = normalizedQuery.value;
  if (normalized === undefined) return;

  query.value = normalized;
  emit("find");
}

async function insertNewline() {
  const textarea = queryInput.value?.textareaRef;
  if (!textarea) return;

  const start = textarea.selectionStart ?? query.value.length;
  const end = textarea.selectionEnd ?? start;

  query.value = `${query.value.slice(0, start)}\n${query.value.slice(end)}`;
  closeSuggestions();

  await nextTick();
  textarea.setSelectionRange(start + 1, start + 1);
}

async function prettify() {
  const pretty = prettifyQueryFilter(query.value);
  if (!pretty) return;

  query.value = pretty;

  // Hand the focus back (the button click took it), cursor at the end.
  await nextTick();
  const textarea = queryInput.value?.textareaRef;
  if (!textarea) return;

  textarea.focus();
  textarea.setSelectionRange(pretty.length, pretty.length);
}

/**
 * Enter runs Find; Cmd/Ctrl+Enter breaks the line for long queries;
 * Option/Alt+Shift+F formats, as in code editors.
 */
function handleQueryKeydown(event: KeyboardEvent) {
  // event.code, not event.key: on macOS Option+Shift+F types a special character.
  if (event.altKey && event.shiftKey && event.code === "KeyF") {
    event.preventDefault();
    prettify();

    return;
  }

  handleKeydown(event); // autocomplete may consume Enter to accept a suggestion

  if (event.defaultPrevented || event.key !== "Enter") return;

  event.preventDefault();

  if (event.metaKey || event.ctrlKey) insertNewline();
  else submit();
}
</script>

<template>
  <form role="search" aria-label="Filter documents" class="flex items-start gap-2" @submit.prevent="submit">
    <QueryFieldPicker :fields="fields" @select="insertField" />

    <div class="relative flex-1">
      <QueryEditor ref="queryInput" v-model="query" :invalid="!isValid" placeholder='{ field: "value" }'
        aria-label="Query filter" title="Enter runs Find — Cmd/Ctrl+Enter adds a line"
        :aria-invalid="!isValid" role="combobox" aria-autocomplete="list" :aria-controls="listboxId"
        :aria-expanded="suggestions.length > 0"
        :aria-activedescendant="suggestions.length ? optionId(highlightedIndex) : undefined"
        @input="refreshSuggestions" @click="refreshSuggestions" @keydown="handleQueryKeydown"
        @blur="closeSuggestions" />

      <UButton type="button" icon="i-lucide-wand-sparkles" size="xs" color="neutral" variant="ghost"
        aria-label="Format query" title="Format query (Option+Shift+F)"
        :disabled="!isValid || !query.trim()" class="absolute right-1.5 bottom-1.5" @click="prettify" />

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
