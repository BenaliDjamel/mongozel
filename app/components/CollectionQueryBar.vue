<script setup lang="ts">
import type { QueryField } from "~/utils/query-shortcuts";

const props = defineProps<{
  /**
   * Known fields of the collection, with a sample value each: they feed
   * the autocomplete suggestions and the field picker.
   */
  fields: QueryField[];
  /** Collection the bar queries; favorites are stored per collection. */
  db: string;
  collection: string;
}>();

const query = defineModel<string>({ required: true });

/** Optional find options, e.g. "{ name: 1 }" / "{ level: -1 }"; empty means off. */
const project = defineModel<string>("project", { required: true });
const sort = defineModel<string>("sort", { required: true });

const emit = defineEmits<{
  find: [];
  reset: [];
}>();

// Forgiving validation: "name: 'x'" without braces counts as valid, because
// submitting normalizes it to "{ name: 'x' }".
const normalizedQuery = computed(() => normalizeQueryFilter(query.value));
const normalizedProject = computed(() => normalizeQueryFilter(project.value));
const normalizedSort = computed(() => normalizeQueryFilter(sort.value));

const isValid = computed(
  () =>
    normalizedQuery.value !== undefined &&
    normalizedProject.value !== undefined &&
    normalizedSort.value !== undefined,
);

// --- Project / sort options ------------------------------------------------

const optionsOpen = ref(false);

const optionsActive = computed(
  () => project.value.trim() !== "" || sort.value.trim() !== "",
);

function toggleOptions() {
  optionsOpen.value = !optionsOpen.value;
}

const queryInput = useTemplateRef("queryInput");

const fieldPaths = computed(() => props.fields.map((field) => field.path));

/**
 * Puts a `field: value` clause into the query with the value placeholder
 * selected, so picking a field leaves only the value to type.
 */
async function insertField(field: QueryField) {
  const inserted = insertQueryClause(query.value, field);

  query.value = inserted.query;

  await nextTick();
  const textarea = queryInput.value?.textareaRef;
  if (!textarea) return;

  textarea.focus();
  textarea.setSelectionRange(inserted.selectionStart, inserted.selectionEnd);
}

// The inputs are rewritten to their normalized form, so what runs is what shows.
function submit() {
  if (!isValid.value) return;

  query.value = normalizedQuery.value!;
  project.value = normalizedProject.value!;
  sort.value = normalizedSort.value!;
  emit("find");
}

async function insertNewline() {
  const textarea = queryInput.value?.textareaRef;
  if (!textarea) return;

  const start = textarea.selectionStart ?? query.value.length;
  const end = textarea.selectionEnd ?? start;

  query.value = `${query.value.slice(0, start)}\n${query.value.slice(end)}`;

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

/** Enter in an option editor runs Find, like in the main filter. */
function handleOptionKeydown(event: KeyboardEvent) {
  // The editor's autocomplete may already have consumed Enter.
  if (event.defaultPrevented || event.key !== "Enter") return;

  event.preventDefault();
  submit();
}

/**
 * A favorite is already normalized: load it into the bar and run it. Not
 * via submit() — a model write reads back stale until the parent
 * re-renders, so submit would resurrect the previous query. The options
 * still get validated and normalized, as they would on a plain Find.
 */
function applyFavorite(text: string) {
  if (
    normalizedProject.value === undefined ||
    normalizedSort.value === undefined
  ) {
    return;
  }

  query.value = text;
  project.value = normalizedProject.value;
  sort.value = normalizedSort.value;
  emit("find");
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

  // The editor's autocomplete may already have consumed Enter.
  if (event.defaultPrevented || event.key !== "Enter") return;

  event.preventDefault();

  if (event.metaKey || event.ctrlKey) insertNewline();
  else submit();
}
</script>

<template>
  <form role="search" aria-label="Filter documents" class="space-y-2" @submit.prevent="submit">
    <div class="flex items-start gap-2">
      <QueryFieldPicker :fields="fields" @select="insertField" />

      <ShellObjectEditor ref="queryInput" v-model="query" class="flex-1" :field-paths="fieldPaths"
        :invalid="normalizedQuery === undefined" placeholder='{ field: "value" }' ariaLabel="Query filter"
        title="Enter runs Find — Cmd/Ctrl+Enter adds a line" @keydown="handleQueryKeydown">
        <UButton type="button" icon="i-lucide-wand-sparkles" size="xs" color="neutral" variant="ghost"
          aria-label="Format query" title="Format query (Option+Shift+F)"
          :disabled="normalizedQuery === undefined || !query.trim()" class="absolute right-1.5 bottom-1.5"
          @click="prettify" />
      </ShellObjectEditor>

      <UButton type="submit" label="Find" :disabled="!isValid" />
      <UButton type="button" label="Reset" color="neutral" variant="subtle" @click="emit('reset')" />
      <UButton type="button" label="Options" :icon="optionsOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :color="optionsActive ? 'primary' : 'neutral'" variant="subtle" :aria-expanded="optionsOpen"
        aria-controls="query-options" title="Projection and sort options" @click="toggleOptions" />

      <!-- Favorites live in localStorage, invisible to the server render. -->
      <ClientOnly>
        <QueryFavorites :db="db" :collection="collection" :query="normalizedQuery || undefined"
          @apply="applyFavorite" />
      </ClientOnly>
    </div>

    <div v-if="optionsOpen" id="query-options" class="flex items-start gap-2">
      <div class="flex-1">
        <span class="mb-1 block text-xs font-medium text-muted">Project</span>
        <ShellObjectEditor v-model="project" :field-paths="fieldPaths"
          :invalid="normalizedProject === undefined" placeholder="{ field: 1 }" ariaLabel="Projection"
          title="Fields to include (1) or exclude (0) — Enter runs Find" @keydown="handleOptionKeydown" />
      </div>

      <div class="flex-1">
        <span class="mb-1 block text-xs font-medium text-muted">Sort</span>
        <ShellObjectEditor v-model="sort" :field-paths="fieldPaths" :invalid="normalizedSort === undefined"
          placeholder="{ field: -1 }" ariaLabel="Sort" title="1 ascending, -1 descending — Enter runs Find"
          @keydown="handleOptionKeydown" />
      </div>
    </div>
  </form>
</template>
