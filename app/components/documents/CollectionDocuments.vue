<script setup lang="ts">
import type { FindDocumentsRequest } from "#shared/api/types";
import type { DocumentsViewMode } from "~/composables/useDocumentsViewPreferences";

const { connectionId, uri, db, collection } = useCollectionContext();

const documentsApi = useDocumentsApi();

// Every ObjectId leaf in the cards below renders a follow button; this
// panel owns the one lookup/picker/navigation instance behind them all.
provideFollowReference();

const { pageSize, view } = useDocumentsViewPreferences();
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

// The query bar's drafts and active query live in a per-collection store,
// not local refs: one component instance serves all tabs, and switching
// away (a tab click, a followed reference) must not wipe what was typed
// or the results it produced.
const queryState = useCollectionQueryState().stateFor(() => ({
  connectionId: connectionId.value,
  db: db.value,
  collection: collection.value,
}));

/** Every field path seen in this collection so far, with a sample value:
 * feeds the query bar's autocomplete and field picker. */
const knownFieldSamples = ref(new Map<string, unknown>());

const { settings, defaultSortText } = useSettings();

/** What find actually sorts by: an explicit sort wins over the default. */
const effectiveSort = computed(
  () => queryState.value.activeSort || defaultSortText.value,
);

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

// Switching collections resets what is per-page and per-sample — reading
// starts at page 1, and another collection's fields must not feed this
// one's autocomplete. The query state deliberately survives the switch:
// it lives in the per-collection store above. The uri is part of the key —
// two clusters can share a db/collection name.
watch(
  [uri, db, collection],
  () => {
    page.value = 1;
    knownFieldSamples.value = new Map();
    allDocumentsExpanded.value = false;
    resetDocumentExpansion();
  },
);

function runFind() {
  queryState.value.activeFilter = queryState.value.queryText.trim();
  queryState.value.activeProject = queryState.value.projectText.trim();
  queryState.value.activeSort = queryState.value.sortText.trim();
  page.value = 1;
}

const { handoff: queryHandoff, takeFindQuery } = useQueryHandoff();

// A query handed to this collection — picked in the sidebar's "My queries"
// or sent by a followed reference: load and run it as soon as this
// component shows its collection — whether that tab was just opened
// (mount), switched to (prop change), or is already active (handoff
// change). It overwrites whatever query the collection had stored: the
// user asked for this one.
watch(
  [db, collection, queryHandoff],
  () => {
    const handed = takeFindQuery(db.value, collection.value);

    if (!handed) return;

    queryState.value.queryText = handed.text;
    runFind();
  },
  { immediate: true },
);

function resetQuery() {
  Object.assign(queryState.value, emptyCollectionQueryState());
  page.value = 1;
}

/** The context menu's "add field to query": append an equality clause for
 * the clicked field into the bar, ready to adjust or run. */
function addFieldToQuery(path: string, value: unknown) {
  queryState.value.queryText = insertQueryValueClause(
    queryState.value.queryText,
    path,
    valueToShellText(value),
  );
}

// One cache entry per collection page and filter: coming back to an already-
// browsed key serves the in-memory payload cache instead of re-querying.
// The connection is keyed by its id plus a hash of the uri (credentials or
// options may change under the same id) — the raw uri may carry credentials
// and must not sit in the payload cache.
const cacheKey = computed(
  () =>
    `documents:${connectionId.value}:${fnv1aHash(uri.value).toString(16)}:${db.value}/${collection.value}?${queryState.value.activeFilter}|${queryState.value.activeProject}|${effectiveSort.value}#${page.value}x${pageSize.value}`,
);

// The body is reactive: paging, filtering or switching collections refetches.
const { data, status, error, refresh } = await useFetch("/api/documents/find", {
  key: cacheKey,
  method: "POST",
  body: computed<FindDocumentsRequest>(() =>
    documentsApi.findDocumentsBody(
      {
        filter: queryState.value.activeFilter,
        project: queryState.value.activeProject,
        sort: effectiveSort.value,
      },
      {
        skip: (page.value - 1) * pageSize.value,
        limit: pageSize.value,
      },
    ),
  ),
  // lazy: the view must render (toolbar, skeletons) while the query runs
  // instead of suspending until the server answers.
  lazy: true,
  default: () => ({ documents: [], total: 0 }),
  // The refresh button must reach the db; everything else may hit the cache.
  getCachedData: (key, nuxtApp, ctx) =>
    ctx.cause === "refresh:manual" ? undefined : nuxtApp.payload.data[key],
});

// Mounting a full page of cards at once freezes the tab — at 500 documents
// the field trees add up to thousands of component instances. Cards mount in
// chunks instead: the next chunk when the sentinel under the list nears the
// viewport, so documents the user never scrolls to are never mounted.
const REVEAL_CHUNK_SIZE = 50;

const revealSentinel = useTemplateRef<HTMLElement>("revealSentinel");

const {
  revealedCount,
  done: revealDone,
  reset: resetReveal,
} = useProgressiveReveal(revealSentinel, {
  itemCount: () => data.value.documents.length,
  chunkSize: REVEAL_CHUNK_SIZE,
});

const visibleDocuments = computed(() =>
  data.value.documents.slice(0, revealedCount.value),
);

// Each page of documents that arrives restarts the reveal and grows the
// known fields.
watch(
  () => data.value.documents,
  (documents) => {
    resetReveal();

    const samples = new Map(knownFieldSamples.value);

    for (const document of documents) collectFieldSamples(document, "", samples);

    knownFieldSamples.value = samples;
  },
  { immediate: true },
);

const queryFields = computed<QueryField[]>(() =>
  queryFieldsFromSamples(knownFieldSamples.value),
);

const queryFieldPaths = computed(() =>
  queryFields.value.map((field) => field.path),
);

const rangeStart = computed(() => (page.value - 1) * pageSize.value + 1);
const rangeEnd = computed(
  () => (page.value - 1) * pageSize.value + data.value.documents.length,
);

// A null total means the server could not count (views reject
// estimatedDocumentCount): a full page is the only hint that more may follow.
const hasNext = computed(() => {
  if (data.value.total === null) {
    return data.value.documents.length === pageSize.value;
  }

  return rangeEnd.value < data.value.total;
});

const rangeText = computed(() => {
  const range = `${formatNumber(rangeStart.value)}–${formatNumber(rangeEnd.value)}`;

  if (data.value.total === null) return range;

  return `${range} of ${formatNumber(data.value.total)}`;
});

function previousPage() {
  if (page.value > 1) page.value -= 1;
}

function nextPage() {
  if (hasNext.value) page.value += 1;
}

const panelRoot = useTemplateRef<HTMLElement>("panelRoot");

// A new page starts reading at document 1: jump the parent scroll panel back
// to the top. The root's scroll-mt matches the panel's p-6, so the resting
// top gap is restored instead of the query bar landing flush at the edge.
watch(page, () => {
  panelRoot.value?.scrollIntoView({ block: "start" });
});

function setView(mode: DocumentsViewMode) {
  view.value = mode;
}

/** One place for the toggle rule: active = tinted accent, inactive = quiet
 * outline — so the two view buttons cannot drift apart. */
function viewToggleProps(mode: DocumentsViewMode) {
  return view.value === mode
    ? { color: "primary" as const, variant: "subtle" as const }
    : { color: "neutral" as const, variant: "outline" as const };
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

const bulkMenuItems = [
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
];

// --- Export ----------------------------------------------------------------

const toast = useToast();

/** Everything the current filter matches (not just this page), as a file. */
const { pending: exporting, run: exportDocuments } = useApiMutation(
  (format: "json" | "csv") =>
    documentsApi.exportDocuments(format, {
      filter: queryState.value.activeFilter,
      project: queryState.value.activeProject,
      sort: effectiveSort.value,
    }),
  {
    toastErrorTitle: "Could not export the documents",
    onSuccess: (text, format) => {
      downloadTextFile(text, `${collection.value}.${format}`, format);
      toast.add({
        title: `Exported ${collection.value}.${format}`,
        icon: "i-lucide-download",
        color: "success",
      });
    },
  },
);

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
  return documentIdentityKey(document, rangeStart.value + index);
}
</script>

<template>
  <div ref="panelRoot" class="scroll-mt-6">
    <!-- Above the error alert so a rejected query can still be corrected. -->
    <CollectionQueryBar v-model="queryState.queryText" v-model:project="queryState.projectText" v-model:sort="queryState.sortText"
      :fields="queryFields" class="mb-1" @find="runFind" @reset="resetQuery" />

    <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-file-x" title="Could not load documents"
      :description="fetchErrorMessage(error)" />

    <template v-else>
      <!-- The toolbar stays mounted while pages load; only the list swaps.
           Pinned to the top of the parent scroll panel; the -mx/px bleed
           matches the panel's p-6 so the bar spans it edge to edge. -->
      <div
        class="sticky top-0 z-10 -mx-6 mb-1 flex items-center justify-end gap-2 border-b border-default bg-default px-6 py-2">
        <!-- Insert and Bulk write; Export is a read and stays available. -->
        <div class="mr-auto flex items-center gap-2">
          <template v-if="!settings.readOnly">
            <UButton icon="i-lucide-plus" label="Insert" size="sm" variant="subtle"
              title="Insert a new document" @click="openInsertModal()" />
            <UDropdownMenu :items="bulkMenuItems">
              <UButton icon="i-lucide-layers" label="Bulk" size="sm" color="neutral" variant="outline"
                trailing-icon="i-lucide-chevron-down" title="Update or delete every matching document" />
            </UDropdownMenu>
          </template>
          <UDropdownMenu :items="exportMenuItems">
            <UButton icon="i-lucide-download" label="Export" size="sm" color="neutral" variant="outline"
              trailing-icon="i-lucide-chevron-down" :loading="exporting"
              title="Download every matching document" />
          </UDropdownMenu>
          <ReadOnlyBadge v-if="settings.readOnly" />
        </div>
        <p v-if="data.documents.length" class="font-mono text-xs text-muted">
          {{ rangeText }}
        </p>
        <USelect v-model="pageSize" :items="DOCUMENTS_PAGE_SIZES" size="sm" color="neutral" variant="outline"
          aria-label="Documents per page" title="Documents per page" class="w-20" />
        <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="outline" aria-label="Refresh"
          title="Reload from the database" @click="refresh()" />
        <DocumentsPager :has-previous="page > 1" :has-next="hasNext" @previous="previousPage" @next="nextPage" />

        <UButton :icon="allDocumentsExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" size="sm"
          color="neutral" variant="outline"
          :aria-label="allDocumentsExpanded ? 'Collapse all documents' : 'Expand all documents'"
          :title="allDocumentsExpanded ? 'Collapse all documents' : 'Expand all documents'"
          :disabled="!data.documents.length" @click="toggleExpandAllDocuments" />

        <UButtonGroup size="sm" class="ml-2">
          <UButton icon="i-lucide-list" aria-label="Field list view" :aria-pressed="view === 'list'"
            v-bind="viewToggleProps('list')" @click="setView('list')" />
          <UButton icon="i-lucide-braces" aria-label="JSON view" :aria-pressed="view === 'json'"
            v-bind="viewToggleProps('json')" @click="setView('json')" />
        </UButtonGroup>
      </div>

      <div v-if="status === 'pending'" role="status" aria-label="Loading documents" class="space-y-3">
        <USkeleton v-for="i in 5" :key="i" class="h-24 w-full rounded-lg" />
      </div>

      <EmptyState v-else-if="!data.documents.length"
        :title="queryState.activeFilter ? 'No documents match this query' : 'This collection has no documents'"
        :description="queryState.activeFilter || settings.readOnly ? undefined : 'Insert your first document to see it here.'"
        class="rounded-lg border border-dashed border-default px-6 py-16">
        <UButton v-if="!queryState.activeFilter && !settings.readOnly" icon="i-lucide-plus" label="Insert document"
          @click="openInsertModal()" />
      </EmptyState>

      <template v-else>
        <!-- isolate: the cards' hover overlays must stack inside the list,
             not above the pinned toolbar. -->
        <ul class="isolate space-y-3">
          <li v-for="(document, index) in visibleDocuments" :key="documentKey(document, index)">
            <DocumentCard :document="document" :field-paths="queryFieldPaths"
              @clone="openInsertModal(document)" @delete="documentToDelete = document"
              @updated="refresh()" @add-to-query="addFieldToQuery" />
          </li>
        </ul>

        <div v-if="!revealDone" ref="revealSentinel" class="h-px" aria-hidden="true" />

        <!-- Reaching the end of a page is the moment to move on: repeat the
             pager here so paging never requires scrolling back up. -->
        <nav v-if="page > 1 || hasNext" aria-label="Document pages"
          class="mt-4 flex items-center justify-center gap-3">
          <p class="font-mono text-xs text-muted">{{ rangeText }}</p>
          <DocumentsPager :has-previous="page > 1" :has-next="hasNext" @previous="previousPage" @next="nextPage" />
        </nav>
      </template>

      <DocumentInsertModal v-model:open="insertModalOpen" :source-document="insertModalState?.source"
        :fields="queryFields" @saved="refresh()" />

      <DocumentDeleteModal v-model:open="deleteModalOpen" :document="documentToDelete" @changed="refresh()" />

      <DocumentsBulkUpdateModal v-model:open="bulkUpdateOpen" :filter="queryState.activeFilter" :matched-total="data.total"
        :field-paths="queryFieldPaths" @changed="refresh()" />

      <DocumentsBulkDeleteModal v-model:open="bulkDeleteOpen" :filter="queryState.activeFilter" :matched-total="data.total"
        @changed="refresh()" />

      <FollowReferencePicker />
    </template>
  </div>
</template>
