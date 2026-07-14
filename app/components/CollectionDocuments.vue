<script setup lang="ts">
const props = defineProps<{
  uri: string;
  db: string;
  collection: string;
}>();

const PAGE_SIZE = 20;
const page = ref(1);

// Restart from the first page when switching collections.
watch(
  () => [props.db, props.collection],
  () => {
    page.value = 1;
  },
);

// One cache entry per collection page: coming back to an already-browsed
// key serves the in-memory payload cache instead of re-querying the cluster.
const cacheKey = computed(
  () => `documents:${props.uri}:${props.db}/${props.collection}#${page.value}`,
);

// The body is reactive: paging or switching collections refetches.
const { data, status, error, refresh } = await useFetch("/api/documents", {
  key: cacheKey,
  method: "POST",
  body: computed(() => ({
    uri: props.uri,
    db: props.db,
    collection: props.collection,
    skip: (page.value - 1) * PAGE_SIZE,
    limit: PAGE_SIZE,
  })),
  server: false,
  default: () => ({ documents: [], total: 0 }),
  // The refresh button must reach the db; everything else may hit the cache.
  getCachedData: (key, nuxtApp, ctx) =>
    ctx.cause === "refresh:manual" ? undefined : nuxtApp.payload.data[key],
});

const rangeStart = computed(() => (page.value - 1) * PAGE_SIZE + 1);
const rangeEnd = computed(
  () => (page.value - 1) * PAGE_SIZE + data.value.documents.length,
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

function pretty(doc: Record<string, unknown>): string {
  return JSON.stringify(doc, null, 2);
}

/** Stable v-for key: the document's ObjectId when it has one. */
function docKey(doc: Record<string, unknown>, i: number): string {
  const id = doc._id as { $oid?: string } | string | undefined;

  if (typeof id === "object" && typeof id?.$oid === "string") return id.$oid;
  if (id !== undefined) return JSON.stringify(id);

  return String(rangeStart.value + i);
}
</script>

<template>
  <div>
    <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-file-x" title="Could not load documents"
      :description="error.data?.message || error.statusMessage || error.message" />

    <div v-else-if="status === 'pending'" class="space-y-3" aria-label="Loading documents">
      <USkeleton v-for="i in 5" :key="i" class="h-24 w-full rounded-lg" />
    </div>

    <div v-else-if="!data.documents.length"
      class="rounded-lg border border-dashed border-default px-6 py-16 text-center">
      <p class="text-sm text-muted">This collection has no documents.</p>
      <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="subtle" label="Refresh" class="mt-4"
        @click="refresh()" />
    </div>

    <template v-else>
      <div class="mb-3 flex justify-end">
        <UButtonGroup size="sm">
          <UButton icon="i-lucide-list" aria-label="Field list view" color="neutral"
            :variant="view === 'list' ? 'solid' : 'subtle'" @click="setView('list')" />
          <UButton icon="i-lucide-braces" aria-label="JSON view" color="neutral"
            :variant="view === 'json' ? 'solid' : 'subtle'" @click="setView('json')" />
        </UButtonGroup>
      </div>

      <div class="space-y-3">
        <article v-for="(doc, i) in data.documents" :key="docKey(doc, i)"
          class="rounded-lg border border-default bg-elevated/40">
          <pre v-if="view === 'json'"
            class="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-toned">{{ pretty(doc) }}</pre>
          <DocumentFields v-else :document="doc" />
        </article>
      </div>

      <footer class="mt-4 flex items-center justify-between">
        <p class="text-sm text-muted">
          {{ rangeStart.toLocaleString("en-US") }}–{{ rangeEnd.toLocaleString("en-US") }}
          of {{ data.total.toLocaleString("en-US") }}
        </p>
        <div class="flex gap-2">
          <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="subtle" aria-label="Refresh"
            title="Reload from the database" class="mr-2" @click="refresh()" />
          <UButton icon="i-lucide-chevron-left" size="sm" color="neutral" variant="subtle" aria-label="Previous page"
            :disabled="page === 1" @click="previousPage" />
          <UButton icon="i-lucide-chevron-right" size="sm" color="neutral" variant="subtle" aria-label="Next page"
            :disabled="!hasNext" @click="nextPage" />
        </div>
      </footer>
    </template>
  </div>
</template>
