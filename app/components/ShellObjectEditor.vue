<script setup lang="ts">
// Shell-syntax object editor with autocomplete: field paths in key
// positions, BSON constructors (ObjectId, ISODate, ...) in value positions.
// Wraps ShellSyntaxEditor with the combobox/listbox ARIA wiring; overlay actions
// (e.g. the query bar's format button) come through the default slot.
const props = defineProps<{
  /** Field paths of the collection, suggested in key positions. */
  fieldPaths: string[];
  /** Accessible name of the editor; also enforced here so no caller forgets it. */
  ariaLabel: string;
  title?: string;
  invalid?: boolean;
  placeholder?: string;
  maxHeightPx?: number;
}>();

const model = defineModel<string>({ required: true });

const emit = defineEmits<{
  /** Fired after autocomplete had its chance to consume the key — check
   * event.defaultPrevented before acting on Enter. */
  keydown: [event: KeyboardEvent];
  /** Cmd/Ctrl+Enter that autocomplete did not consume — hosts whose primary
   * action is saving listen to this instead of decoding the keydown. */
  submit: [];
}>();

const editor = useTemplateRef("editor");

/** Unique per instance, so several editors never share option ids. */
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
  query: model,
  fieldPaths: () => props.fieldPaths,
  input: () => editor.value?.textareaRef ?? undefined,
});

function handleEditorKeydown(event: KeyboardEvent) {
  handleKeydown(event); // autocomplete may consume Enter and the arrows

  if (
    !event.defaultPrevented &&
    (event.metaKey || event.ctrlKey) &&
    event.key === "Enter"
  ) {
    emit("submit");
  }

  // The raw keydown still follows, for hosts with their own key handling
  // (the query bar turns Cmd/Ctrl+Enter into a newline instead).
  emit("keydown", event);
}

defineExpose({
  textareaRef: computed(() => editor.value?.textareaRef),
  /** Dialogs hosting this editor must not close on the Escape that
   * dismisses the suggestion list (its handler runs at document level,
   * before the editor's own). */
  suggestionsOpen: computed(() => suggestions.value.length > 0),
});
</script>

<template>
  <div class="relative">
    <ShellSyntaxEditor ref="editor" v-model="model" :invalid="invalid" :placeholder="placeholder"
      :max-height-px="maxHeightPx" :aria-label="ariaLabel" :title="title" :aria-invalid="invalid" role="combobox"
      aria-autocomplete="list" :aria-controls="listboxId" :aria-expanded="suggestions.length > 0"
      :aria-activedescendant="suggestions.length ? optionId(highlightedIndex) : undefined"
      @input="refreshSuggestions" @click="refreshSuggestions" @keydown="handleEditorKeydown"
      @blur="closeSuggestions" />

    <slot />

    <ul v-if="suggestions.length" :id="listboxId" role="listbox" aria-label="Suggestions"
      class="absolute top-full right-0 left-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-default bg-default py-1 shadow-lg">
      <li v-for="(suggestion, index) in suggestions" :id="optionId(index)" :key="suggestion.label" role="option"
        :aria-selected="index === highlightedIndex" :title="suggestion.description" :class="[
          'flex cursor-pointer items-center justify-between gap-4 px-3 py-1.5',
          index === highlightedIndex && 'bg-elevated',
        ]" @mousedown.prevent @click="acceptSuggestion(suggestion)" @mousemove="highlightedIndex = index">
        <span class="truncate font-mono text-xs text-highlighted">{{ suggestion.label }}</span>
        <span class="text-xs text-dimmed">{{ suggestion.kind }}</span>
      </li>
    </ul>
  </div>
</template>
