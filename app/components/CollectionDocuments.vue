<script setup lang="ts">
import type {
  ExportDocumentsRequest,
  FindDocumentsRequest,
} from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";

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
const projectText = ref("");
const sortText = ref("");

/** The filter and options the current results were fetched with. */
const activeFilter = ref("");
const activeProject = ref("");
const activeSort = ref("");

/** Every field path seen in this collection so far, with a sample value:
 * feeds the query bar's autocomplete and field picker. */
const knownFieldSamples = ref(new Map<string, unknown>());

const { settings, defaultSortText } = useSettings();

/** What find actually sorts by: an explicit sort wins over the default. */
const effectiveSort = computed(() => activeSort.value || defaultSortText.value);

// Expand/collapse-all across every document card; each card relays the
// command into its own field tree and keeps its per-card toggle in sync.
const {
  expandAll: expandAllDocuments,
  collapseAll: collapseAllDocuments,
  reset: resetDocumentExpansion,
} = provideDocumentListExpansion();

const allDocumentsExpanded = ref(false);

function toggleExpandAllDocuments() {
  if (allDocumentsExpanded.value) collapseAllDocuments();
  else expandAllDocuments();

  allDocumentsExpanded.value = !allDocumentsExpanded.value;
}

// Every collection starts fresh: the query state resets like the Reset
// button's, plus no known fields and no expand-all regime.
watch(
  () => [props.db, props.collection],
  () => {
    resetQuery();
    knownFieldSamples.value = new Map();
    allDocumentsExpanded.value = false;
    resetDocumentExpansion();
  },
);

function runFind() {
  activeFilter.value = queryText.value.trim();
  activeProject.value = projectText.value.trim();
  activeSort.value = sortText.value.trim();
  page.value = 1;
}

const { handoff: queryHandoff, take: takeQueryHandoff } = useQueryHandoff();

// A favorite picked in the sidebar's "My queries": load and run it as soon
// as this component shows its collection — whether that tab was just
// opened (mount), switched to (prop change), or is already active
// (handoff change). Registered after the reset watcher, so a collection
// switch resets first and the handed-over query lands on a clean slate.
watch(
  [() => props.db, () => props.collection, queryHandoff],
  () => {
    const handedText = takeQueryHandoff(props.db, props.collection);

    if (handedText === undefined) return;

    queryText.value = handedText;
    runFind();
  },
  { immediate: true },
);

function resetQuery() {
  queryText.value = "";
  projectText.value = "";
  sortText.value = "";
  activeFilter.value = "";
  activeProject.value = "";
  activeSort.value = "";
  page.value = 1;
}

/** The context menu's "add field to query": append an equality clause for
 * the clicked field into the bar, ready to adjust or run. */
function addFieldToQuery(path: string, value: unknown) {
  queryText.value = insertQueryValueClause(
    queryText.value,
    path,
    valueToShellText(value),
  );
}

// One cache entry per collection page and filter: coming back to an already-
// browsed key serves the in-memory payload cache instead of re-querying.
const cacheKey = computed(
  () =>
    `documents:${props.uri}:${props.db}/${props.collection}?${activeFilter.value}|${activeProject.value}|${effectiveSort.value}#${page.value}x${pageSize.value}`,
);

// The body is reactive: paging, filtering or switching collections refetches.
const { data, status, error, refresh } = await useFetch("/api/documents/find", {
  key: cacheKey,
  method: "POST",
  body: computed<FindDocumentsRequest>(() => ({
    uri: props.uri,
    db: props.db,
    collection: props.collection,
    filter: activeFilter.value || undefined,
    project: activeProject.value || undefined,
    sort: effectiveSort.value || undefined,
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

/** Insert-modal state: undefined = closed, {} = blank insert, { source } = clone. */
const insertModalState = ref<{ source?: Record<string, unknown> }>();

const insertModalOpen = computed({
  get: () => insertModalState.value !== undefined,
  set: (isOpen) => {
    if (!isOpen) insertModalState.value = undefined;
  },
});

/** Open the insert dialog — blank, or seeded with a document to clone. */
function openInsertModal(source?: Record<string, unknown>) {
  insertModalState.value = source === undefined ? {} : { source };
}

/** Bulk actions apply to whatever the current filter matches. */
const bulkUpdateOpen = ref(false);
const bulkDeleteOpen = ref(false);

const bulkMenuItems = computed(() => [
  {
    label: "Update matching…",
    icon: "i-lucide-pencil-ruler",
    onSelect: () => {
      bulkUpdateOpen.value = true;
    },
  },
  {
    label: "Delete matching…",
    icon: "i-lucide-trash-2",
    color: "error" as const,
    onSelect: () => {
      bulkDeleteOpen.value = true;
    },
  },
]);

// --- Export ----------------------------------------------------------------

const toast = useToast();
const exporting = ref(false);

/** Everything the current filter matches (not just this page), as a file. */
async function exportDocuments(format: "json" | "csv") {
  if (exporting.value) return;

  exporting.value = true;

  try {
    const text = await $fetch<string>("/api/documents/export", {
      method: "POST",
      responseType: "text",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        filter: activeFilter.value || undefined,
        project: activeProject.value || undefined,
        sort: activeSort.value || undefined,
        format,
      } satisfies ExportDocumentsRequest,
    });

    downloadTextFile(text, `${props.collection}.${format}`, format);
    toast.add({
      title: `Exported ${props.collection}.${format}`,
      icon: "i-lucide-download",
      color: "success",
    });
  } catch (error) {
    toast.add({
      title: "Could not export the documents",
      description: fetchErrorMessage(error as FetchErrorLike),
      icon: "i-lucide-file-x",
      color: "error",
    });
  } finally {
    exporting.value = false;
  }
}

const exportMenuItems = [
  {
    label: "Export as JSON",
    icon: "i-lucide-braces",
    onSelect: () => exportDocuments("json"),
  },
  {
    label: "Export as CSV",
    icon: "i-lucide-table",
    onSelect: () => exportDocuments("csv"),
  },
];

/** Target of the delete confirmation; set by a card's delete action. */
const documentToDelete = ref<Record<string, unknown>>();

const deleteModalOpen = computed({
  get: () => documentToDelete.value !== undefined,
  set: (isOpen) => {
    if (!isOpen) documentToDelete.value = undefined;
  },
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
    <CollectionQueryBar v-model="queryText" v-model:project="projectText" v-model:sort="sortText"
      :fields="queryFields" :db="db" :collection="collection" class="mb-3" @find="runFind" @reset="resetQuery" />

    <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-file-x" title="Could not load documents"
      :description="fetchErrorMessage(error)" />

    <template v-else>
      <!-- The toolbar stays mounted while pages load; only the list swaps. -->
      <div class="mb-3 flex items-center justify-end gap-2">
        <!-- Insert and Bulk write; Export is a read and stays available. -->
        <div class="mr-auto flex items-center gap-2">
          <template v-if="!settings.readOnly">
            <UButton icon="i-lucide-plus" label="Insert" size="sm"
              title="Insert a new document" @click="openInsertModal()" />
            <UDropdownMenu :items="bulkMenuItems">
              <UButton icon="i-lucide-layers" label="Bulk" size="sm" color="neutral" variant="subtle"
                trailing-icon="i-lucide-chevron-down" title="Update or delete every matching document" />
            </UDropdownMenu>
          </template>
          <UDropdownMenu :items="exportMenuItems">
            <UButton icon="i-lucide-download" label="Export" size="sm" color="neutral" variant="subtle"
              trailing-icon="i-lucide-chevron-down" :loading="exporting"
              title="Download every matching document" />
          </UDropdownMenu>
        </div>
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

        <UButton :icon="allDocumentsExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="sm"
          color="neutral" variant="subtle"
          :aria-label="allDocumentsExpanded ? 'Collapse all documents' : 'Expand all documents'"
          :title="allDocumentsExpanded ? 'Collapse all documents' : 'Expand all documents'"
          :disabled="!data.documents.length" @click="toggleExpandAllDocuments" />

        <UButtonGroup size="sm" class="ml-2">
          <UButton icon="i-lucide-list" aria-label="Field list view" :aria-pressed="view === 'list'" color="neutral"
            :variant="view === 'list' ? 'solid' : 'subtle'" @click="setView('list')" />
          <UButton icon="i-lucide-braces" aria-label="JSON view" :aria-pressed="view === 'json'" color="neutral"
            :variant="view === 'json' ? 'solid' : 'subtle'" @click="setView('json')" />
        </UButtonGroup>
      </div>

      <div v-if="status === 'pending'" role="status" aria-label="Loading documents" class="space-y-3">
        <USkeleton v-for="i in 5" :key="i" class="h-24 w-full rounded-lg" />
      </div>

      <EmptyState v-else-if="!data.documents.length"
        :title="activeFilter ? 'No documents match this query' : 'This collection has no documents'"
        :description="activeFilter || settings.readOnly ? undefined : 'Insert your first document to see it here.'"
        class="rounded-lg border border-dashed border-default px-6 py-16">
        <UButton v-if="!activeFilter && !settings.readOnly" icon="i-lucide-plus" label="Insert document"
          @click="openInsertModal()" />
      </EmptyState>

      <ul v-else class="space-y-3">
        <li v-for="(document, index) in data.documents" :key="documentKey(document, index)">
          <DocumentCard :document="document" :view="view" :fields="queryFields" :uri="uri" :db="db"
            :collection="collection" @clone="openInsertModal(document)" @delete="documentToDelete = document"
            @updated="refresh()" @add-to-query="addFieldToQuery" />
        </li>
      </ul>

      <DocumentInsertModal v-model:open="insertModalOpen" :source-document="insertModalState?.source"
        :fields="queryFields" :uri="uri" :db="db" :collection="collection" @saved="refresh()" />

      <DocumentDeleteModal v-model:open="deleteModalOpen" :document="documentToDelete" :uri="uri" :db="db"
        :collection="collection" @changed="refresh()" />

      <DocumentsBulkUpdateModal v-model:open="bulkUpdateOpen" :filter="activeFilter" :matched-total="data.total"
        :fields="queryFields" :uri="uri" :db="db" :collection="collection" @changed="refresh()" />

      <DocumentsBulkDeleteModal v-model:open="bulkDeleteOpen" :filter="activeFilter" :matched-total="data.total"
        :uri="uri" :db="db" :collection="collection" @changed="refresh()" />
    </template>
  </div>
</template>
