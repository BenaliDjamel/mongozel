<script setup lang="ts">
import type { IndexInfo, ListIndexesRequest } from "#shared/api/types";

const { connectionId, uri, db, collection } = useCollectionContext();

const documentsApi = useDocumentsApi();

const { settings } = useSettings();

// One cache entry per collection: coming back to an already-visited
// collection serves the cached list; the refresh button reaches the db.
// The connection is keyed by its id plus a hash of the uri (credentials or
// options may change under the same id) — the raw uri may carry credentials
// and must not sit in the payload cache.
const cacheKey = computed(
  () =>
    `indexes:${connectionId.value}:${fnv1aHash(uri.value).toString(16)}:${db.value}/${collection.value}`,
);

// The body is reactive: switching collections refetches.
const { data: indexes, status, error, refresh } = await useFetch("/api/indexes/list", {
  key: cacheKey,
  method: "POST",
  body: computed<ListIndexesRequest>(() => documentsApi.listIndexesBody()),
  server: false,
  // lazy: the view must render (toolbar, skeletons) while the list loads
  // instead of suspending until the server answers.
  lazy: true,
  default: () => [],
  // Create/drop refresh the list; everything else may hit the cache.
  getCachedData: (key, nuxtApp, ctx) =>
    ctx.cause === "refresh:manual" ? undefined : nuxtApp.payload.data[key],
});

interface IndexPropertyBadge {
  label: string;
  title?: string;
}

/** The property badges of one index, in a stable display order. */
function propertyBadges(index: IndexInfo): IndexPropertyBadge[] {
  const badges: IndexPropertyBadge[] = [];

  if (index.unique) {
    badges.push({ label: "unique", title: "Indexed values cannot repeat" });
  }

  if (index.sparse) {
    badges.push({ label: "sparse", title: "Skips documents without the indexed fields" });
  }

  if (index.hidden) {
    badges.push({ label: "hidden", title: "Not considered by the query planner" });
  }

  if (index.expireAfterSeconds !== undefined) {
    badges.push({
      label: `ttl ${formatNumber(index.expireAfterSeconds)}s`,
      title: `Documents expire ${formatNumber(index.expireAfterSeconds)} seconds after the indexed date`,
    });
  }

  if (index.partialFilterText) {
    badges.push({ label: "partial", title: `Only indexes ${index.partialFilterText}` });
  }

  return badges;
}

/** The _id index is mandatory, so it has no drop affordance. */
function canDrop(index: IndexInfo): boolean {
  return !settings.value.readOnly && index.name !== "_id_";
}

const createModalOpen = ref(false);

function openCreateModal() {
  createModalOpen.value = true;
}

/** Target of the drop confirmation; set by a row's drop action. */
const indexToDrop = ref<IndexInfo>();

const dropModalOpen = computed({
  get: () => indexToDrop.value !== undefined,
  set: (isOpen) => {
    if (!isOpen) indexToDrop.value = undefined;
  },
});

function requestDrop(index: IndexInfo) {
  indexToDrop.value = index;
}
</script>

<template>
  <div>
    <UAlert v-if="error" color="error" variant="subtle" icon="i-lucide-file-x" title="Could not load the indexes"
      :description="fetchErrorMessage(error)" />

    <template v-else>
      <!-- The toolbar stays mounted while the list loads; only the table swaps. -->
      <div class="mb-3 flex items-center gap-2">
        <UButton v-if="!settings.readOnly" icon="i-lucide-plus" label="Create index" size="sm" variant="subtle"
          title="Create an index on this collection" @click="openCreateModal()" />

        <span class="flex-1" />

        <p v-if="indexes.length" class="font-mono text-xs text-muted">
          {{ formatCount(indexes.length, "index", "indexes") }}
        </p>
        <UButton icon="i-lucide-refresh-cw" size="sm" color="neutral" variant="outline" aria-label="Refresh"
          title="Reload from the database" @click="refresh()" />
      </div>

      <div v-if="status === 'pending'" role="status" aria-label="Loading indexes" class="space-y-3">
        <USkeleton v-for="i in 3" :key="i" class="h-12 w-full rounded-lg" />
      </div>

      <EmptyState v-else-if="!indexes.length" icon="i-lucide-key-round" title="No indexes"
        description="This collection reports no indexes."
        class="rounded-lg border border-dashed border-default px-6 py-16">
        <UButton v-if="!settings.readOnly" icon="i-lucide-plus" label="Create index"
          @click="openCreateModal()" />
      </EmptyState>

      <div v-else class="overflow-x-auto rounded-lg border border-default">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-default bg-elevated/60 text-left text-xs text-muted">
              <th scope="col" class="px-4 py-2.5 font-medium">Name and definition</th>
              <th scope="col" class="px-4 py-2.5 font-medium">Properties</th>
              <th scope="col" class="px-4 py-2.5 font-medium" title="On-disk size of the index">Size</th>
              <th scope="col" class="px-4 py-2.5 font-medium"
                title="Operations that used the index since its counter last reset">
                Usage
              </th>
              <th scope="col" class="px-4 py-2.5">
                <span class="sr-only">Actions</span>
              </th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="index in indexes" :key="index.name"
              class="border-t border-default align-top transition-colors first:border-t-0 hover:bg-muted/50">
              <td class="px-4 py-3">
                <p class="font-mono font-medium text-highlighted">{{ index.name }}</p>

                <ul class="mt-1.5 flex flex-wrap gap-1.5" aria-label="Indexed fields">
                  <li v-for="part in index.keyParts" :key="part.field"
                    class="flex items-center gap-1 rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs text-muted">
                    {{ part.field }}
                    <template v-if="part.value === 1">
                      <UIcon name="i-lucide-arrow-up" class="size-3" aria-hidden="true" />
                      <span class="sr-only">ascending</span>
                    </template>
                    <template v-else-if="part.value === -1">
                      <UIcon name="i-lucide-arrow-down" class="size-3" aria-hidden="true" />
                      <span class="sr-only">descending</span>
                    </template>
                    <span v-else class="text-dimmed">{{ part.value }}</span>
                  </li>
                </ul>
              </td>

              <td class="px-4 py-3">
                <ul v-if="propertyBadges(index).length" class="flex flex-wrap gap-1.5" aria-label="Index properties">
                  <li v-for="badge in propertyBadges(index)" :key="badge.label">
                    <UBadge color="neutral" variant="subtle" class="font-mono" :title="badge.title">
                      {{ badge.label }}
                    </UBadge>
                  </li>
                </ul>
                <span v-else class="text-dimmed" aria-label="No special properties">—</span>
              </td>

              <td class="px-4 py-3 font-mono text-muted">
                <template v-if="index.sizeBytes !== undefined">{{ formatByteSize(index.sizeBytes) }}</template>
                <span v-else class="text-dimmed" title="Storage statistics are unavailable on this deployment">—</span>
              </td>

              <td class="px-4 py-3">
                <template v-if="index.usage">
                  <p class="font-mono text-muted">{{ formatNumber(index.usage.operations) }} ops</p>
                  <p v-if="index.usage.since" class="mt-0.5 text-xs text-dimmed">
                    since <time :datetime="index.usage.since">{{ formatDay(index.usage.since) }}</time>
                  </p>
                </template>
                <span v-else class="text-dimmed" title="Usage statistics are unavailable for this index">—</span>
              </td>

              <td class="px-4 py-3 text-right">
                <UButton v-if="canDrop(index)" icon="i-lucide-trash-2" size="xs" color="error" variant="ghost"
                  :aria-label="`Drop index ${index.name}`" :title="`Drop ${index.name}`"
                  @click="requestDrop(index)" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <IndexCreateModal v-model:open="createModalOpen" @created="refresh()" />

      <IndexDropModal v-model:open="dropModalOpen" :index="indexToDrop" @dropped="refresh()" />
    </template>
  </div>
</template>
