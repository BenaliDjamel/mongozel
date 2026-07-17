<script setup lang="ts">
const props = defineProps<{
  uri: string;
  db: string;
  collection: string;
}>();

const PAGE_SIZES = [25, 100, 500];

// A preference, not per-collection state: shared across collections and tabs.
const pageSize = useState<number>("documents-page-size", () => 25);
const page = ref(1);

// A new size renumbers the pages, so the current index is meaningless.
// Sync flush: the page must reset before the fetch body recomputes, or a
// request for the stale page at the new size goes out first.
watch(
  pageSize,
  () => {
    page.value = 1;
  },
  { flush: "sync" },
);

/** What the query bar shows; only becomes effective when Find runs. */
const queryText = ref("");

/** The filter the current results were fetched with. */
const activeFilter = ref("");

/** Every field path seen in this collection so far, with a sample value:
 * feeds the query bar's autocomplete and field picker. */
const knownFieldSamples = ref(new Map<string, unknown>());

// Every collection starts fresh: first page, no filter, no known fields.
watch(
  () => [props.db, props.collection],
  () => {
    page.value = 1;
    queryText.value = "";
    activeFilter.value = "";
    knownFieldSamples.value = new Map();
  },
);

function runFind() {
  activeFilter.value = queryText.value.trim();
  page.value = 1;
}

function resetQuery() {
  queryText.value = "";
  activeFilter.value = "";
  page.value = 1;
}

// One cache entry per collection page and filter: coming back to an already-
// browsed key serves the in-memory payload cache instead of re-querying.
const cacheKey = computed(
  () =>
    `documents:${props.uri}:${props.db}/${props.collection}?${activeFilter.value}#${page.value}x${pageSize.value}`,
);

// The body is reactive: paging, filtering or switching collections refetches.
const { data, status, error, refresh } = await useFetch("/api/documents/find", {
  key: cacheKey,
  method: "POST",
  body: computed(() => ({
    uri: props.uri,
    db: props.db,
    collection: props.collection,
    filter: activeFilter.value || undefined,
    skip: (page.value - 1) * pageSize.value,
    limit: pageSize.value,
  })),
  server: false,
  default: () => ({ documents: [], total: 0 }),
  // The refresh button must reach the db; everything else may hit the cache.
  getCachedData: (key, nuxtApp, ctx) =>
    ctx.cause === "refresh:manual" ? undefined : nuxtApp.payload.data[key],
});

// Grow the known fields with every page of documents that arrives.
watch(
  () => data.value.documents,
  (documents) => {
    const samples = new Map(knownFieldSamples.value);

    for (const document of documents) collectFieldSamples(document, "", samples);

    knownFieldSamples.value = samples;
  },
  { immediate: true },
);

const queryFields = computed<QueryField[]>(() =>
  sortQueryFields(
    [...knownFieldSamples.value.entries()].map(([path, sample]) => ({
      path,
      sample,
    })),
  ),
);

const rangeStart = computed(() => (page.value - 1) * pageSize.value + 1);
const rangeEnd = computed(
  () => (page.value - 1) * pageSize.value + data.value.documents.length,
);
const hasNext = computed(() => rangeEnd.value < data.value.total);

function previousPage() {
  if (page.value > 1) page.value -= 1;
}

function nextPage() {
  if (hasNext.value) page.value += 1;
}

// Compass-style field list vs raw JSON; shared across collections and tabs.
const view = useState<"list" | "json">("documents-view-mode", () => "list");

function setView(mode: "list" | "json") {
  view.value = mode;
}

// Expand/collapse-all over every rendered document, in both views.
const { expandAll, collapseAll, reset: resetTreeExpansion } =
  provideDocumentTreeExpansion();

const allExpanded = ref(false);

function toggleExpandAll() {
  if (allExpanded.value) collapseAll();
  else expandAll();

  allExpanded.value = !allExpanded.value;
}

// Other documents mean other trees: they mount collapsed, so the toggle
// must offer "expand all" again instead of mirroring a stale regime.
watch(cacheKey, () => {
  allExpanded.value = false;
  resetTreeExpansion();
});

/** Stable v-for key: the document's ObjectId when it has one. */
function documentKey(document: Record<string, unknown>, index: number): string {
  const id = document._id as { $oid?: string } | string | undefined;

  if (typeof id === "object" && typeof id?.$oid === "string") return id.$oid;
  if (id !== undefined) return JSON.stringify(id);

  return String(rangeStart.value + index);
}
</script>

<template>
  <div>
    <!-- Above the error alert so a rejected query can still be corrected. -->
    <CollectionQueryBar v-model="queryText" :fields="queryFields" class="mb-3" @find="runFind"
      @reset="resetQuery" />

    <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-file-x" title="Could not load documents"
      :description="fetchErrorMessage(error)" />

    <template v-else>
      <!-- The toolbar stays mounted while pages load; only the list swaps. -->
      <div class="mb-3 flex items-center justify-end gap-2">
        <p v-if="data.documents.length" class="text-sm text-muted">
          {{ formatNumber(rangeStart) }}–{{ formatNumber(rangeEnd) }} of {{ formatNumber(data.total) }}
        </p>
        <USelect v-model="pageSize" :items="PAGE_SIZES" size="sm" color="neutral" variant="subtle"
          aria-label="Documents per page" title="Documents per page" class="w-20" />
        <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="subtle" aria-label="Refresh"
          title="Reload from the database" @click="refresh()" />
        <UButton icon="i-lucide-chevron-left" size="sm" color="neutral" variant="subtle" aria-label="Previous page"
          :disabled="page === 1" @click="previousPage" />
        <UButton icon="i-lucide-chevron-right" size="sm" color="neutral" variant="subtle" aria-label="Next page"
          :disabled="!hasNext" @click="nextPage" />

        <!-- The label names the action it will perform, so no aria-pressed:
             mixing both would announce e.g. "Collapse all fields, pressed". -->
        <UButton :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="sm"
          color="neutral" variant="subtle" :aria-label="allExpanded ? 'Collapse all fields' : 'Expand all fields'"
          :title="allExpanded ? 'Collapse all fields' : 'Expand all fields'" :disabled="!data.documents.length"
          class="ml-2" @click="toggleExpandAll" />

        <UButtonGroup size="sm">
          <UButton icon="i-lucide-list" aria-label="Field list view" color="neutral"
            :variant="view === 'list' ? 'solid' : 'subtle'" @click="setView('list')" />
          <UButton icon="i-lucide-braces" aria-label="JSON view" color="neutral"
            :variant="view === 'json' ? 'solid' : 'subtle'" @click="setView('json')" />
        </UButtonGroup>
      </div>

      <div v-if="status === 'pending'" role="status" aria-label="Loading documents" class="space-y-3">
        <USkeleton v-for="i in 5" :key="i" class="h-24 w-full rounded-lg" />
      </div>

      <EmptyState v-else-if="!data.documents.length"
        :title="activeFilter ? 'No documents match this query' : 'This collection has no documents'"
        :description="activeFilter ? undefined : 'Insert a document from another client and refresh to see it here.'"
        class="rounded-lg border border-dashed border-default px-6 py-16" />

      <ul v-else class="space-y-3">
        <li v-for="(document, index) in data.documents" :key="documentKey(document, index)">
          <article class="rounded-lg border border-default bg-elevated/40">
            <DocumentJson v-if="view === 'json'" :document="document" />
            <DocumentFields v-else :document="document" />
          </article>
        </li>
      </ul>
    </template>
  </div>
</template>
