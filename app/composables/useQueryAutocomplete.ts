import type { Ref } from "vue";
import type { QuerySuggestion, QueryToken } from "~/utils/query-autocomplete";

interface QueryAutocompleteOptions {
  /** The query text the suggestions read from and write to. */
  query: Ref<string>;
  /** Field paths of the collection, suggested in key positions. */
  fieldPaths: () => string[];
  /** The native input or textarea, needed for the cursor position. */
  input: () => HTMLInputElement | HTMLTextAreaElement | undefined;
}

/** At most this many suggestions show at once. */
const SUGGESTION_LIMIT = 8;

/**
 * Compass-style autocomplete for a query input: field paths in key positions,
 * BSON constructors (ObjectId, ISODate, ...) in value positions.
 * Bind `refreshSuggestions` to input/click, `handleKeydown` to keydown and
 * `closeSuggestions` to blur.
 */
export function useQueryAutocomplete(options: QueryAutocompleteOptions) {
  const { query, fieldPaths, input } = options;

  const suggestions = ref<QuerySuggestion[]>([]);
  const highlightedIndex = ref(0);
  const activeToken = ref<QueryToken>();

  // Read text and cursor from the DOM input: during a native input event the
  // v-model may not have received the new value yet, and reading the ref
  // there would leave the suggestions one keystroke behind.
  function currentQueryText(): string {
    return input()?.value ?? query.value;
  }

  function cursorPosition(): number {
    return input()?.selectionStart ?? currentQueryText().length;
  }

  function refreshSuggestions() {
    const found = querySuggestionsAt(
      currentQueryText(),
      cursorPosition(),
      fieldPaths(),
      SUGGESTION_LIMIT,
    );

    activeToken.value = found?.token;
    suggestions.value = found?.suggestions ?? [];
    highlightedIndex.value = 0;
  }

  function closeSuggestions() {
    suggestions.value = [];
    activeToken.value = undefined;
  }

  async function acceptSuggestion(suggestion: QuerySuggestion) {
    const inputElement = input();
    const token = activeToken.value;
    if (!inputElement || !token) return;

    const applied = applyQuerySuggestion(
      currentQueryText(),
      token,
      cursorPosition(),
      suggestion,
    );

    query.value = applied.query;
    closeSuggestions();

    // Put the cursor where typing continues: after an inserted field path,
    // or between the quotes of an inserted constructor.
    await nextTick();
    inputElement.focus();
    inputElement.setSelectionRange(applied.cursor, applied.cursor);
  }

  function moveHighlight(step: number) {
    const count = suggestions.value.length;

    highlightedIndex.value = (highlightedIndex.value + step + count) % count;
  }

  /** No-op while the list is closed, so Enter still submits the form. */
  function handleKeydown(event: KeyboardEvent) {
    if (!suggestions.value.length) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveHighlight(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveHighlight(-1);
        break;
      case "Enter":
        event.preventDefault();
        acceptSuggestion(suggestions.value[highlightedIndex.value]!);
        break;
      case "Escape":
        // Innermost layer first: only the list closes, not a dialog above.
        event.preventDefault();
        event.stopPropagation();
        closeSuggestions();
        break;
    }
  }

  return {
    suggestions,
    highlightedIndex,
    refreshSuggestions,
    closeSuggestions,
    acceptSuggestion,
    handleKeydown,
  };
}
