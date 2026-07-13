<script setup lang="ts">
interface CollectionTab {
  db: string;
  col: string;
}

const route = useRoute();
const router = useRouter();
const { connections } = useConnections();

const databases = SAMPLE_DATABASES;

const connection = computed(() =>
  connections.value.find((c) => c.id === route.params.id),
);

// Connections live in localStorage, so an unknown id (stale link, cleared
// storage) can only be detected on the client after the store self-loads.
onMounted(() => {
  if (!connection.value) navigateTo("/", { replace: true });
});

useHead({
  title: computed(() =>
    connection.value ? `${connection.value.name} — Mongozel` : "Mongozel",
  ),
});

const selectedDb = computed(() => (route.query.db as string) || undefined);
const selectedCollection = computed(() => (route.query.col as string) || undefined);

const selected = computed(() => {
  const db = databases.find((d) => d.name === selectedDb.value);
  const collection = db?.collections.find((c) => c.name === selectedCollection.value);

  return db && collection ? { db, collection } : undefined;
});

/** Open tabs, per connection; survives in-app navigation but not a refresh. */
const tabs = useState<CollectionTab[]>(
  `connection-tabs:${route.params.id}`,
  () => [],
);

// Whatever collection the URL points at gets a tab — covers sidebar selection,
// a refreshed page, and shared links alike.
watch(
  selected,
  (sel) => {
    if (!sel) return;
    const exists = tabs.value.some(
      (t) => t.db === sel.db.name && t.col === sel.collection.name,
    );
    if (!exists) tabs.value.push({ db: sel.db.name, col: sel.collection.name });
  },
  { immediate: true },
);

function isActive(tab: CollectionTab): boolean {
  return tab.db === selectedDb.value && tab.col === selectedCollection.value;
}

function openTab(db: string, col: string) {
  router.replace({ query: { db, col } });
}

function closeTab(tab: CollectionTab) {
  const i = tabs.value.findIndex((t) => t.db === tab.db && t.col === tab.col);
  if (i === -1) return;

  const wasActive = isActive(tab);
  tabs.value.splice(i, 1);

  if (!wasActive) return;

  // Activate the right-hand neighbor, else the left one, else nothing.
  const next = tabs.value[i] ?? tabs.value[i - 1];
  if (next) openTab(next.db, next.col);
  else router.replace({ query: {} });
}
</script>

<template>
  <ClientOnly>
    <div v-if="connection" class="flex h-screen flex-col">
      <header class="flex h-14 shrink-0 items-center gap-3 border-b border-default px-4">
        <NuxtLink to="/" title="Back to connections"
          class="flex size-8 items-center justify-center rounded-lg bg-sky-300 font-mono text-sm font-bold text-slate-900">
          { }
        </NuxtLink>

        <span class="font-semibold text-highlighted">{{ connection.name }}</span>

        <template v-if="selected">
          <span class="text-dimmed">/</span>
          <span class="font-mono text-sm text-muted">{{ selected.db.name }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3.5 text-dimmed" />
          <span class="font-mono text-sm text-highlighted">{{ selected.collection.name }}</span>
        </template>
      </header>

      <div class="flex min-h-0 flex-1">
        <aside class="w-72 shrink-0 overflow-y-auto border-r border-default p-3">
          <CollectionsSidebar :databases="databases" :selected-db="selectedDb" :selected-collection="selectedCollection"
            @select="openTab" />
        </aside>

        <div class="flex min-w-0 flex-1 flex-col">
          <div v-if="tabs.length" role="tablist"
            class="flex shrink-0 items-center overflow-x-auto border-b border-default">
            <div v-for="tab in tabs" :key="`${tab.db}/${tab.col}`" role="tab" tabindex="0"
              :aria-selected="isActive(tab)" :title="`${tab.db} › ${tab.col}`" :class="[
                'flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 font-mono text-sm transition-colors',
                isActive(tab)
                  ? 'border-primary text-highlighted'
                  : 'border-transparent text-muted hover:text-highlighted',
              ]" @click="openTab(tab.db, tab.col)" @keydown.enter="openTab(tab.db, tab.col)">
              <span>{{ tab.col }}</span>
              <button type="button" :aria-label="`Close ${tab.col}`"
                class="rounded p-0.5 text-dimmed hover:bg-elevated hover:text-highlighted" @click.stop="closeTab(tab)">
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </div>
          </div>

          <main class="min-w-0 flex-1 overflow-y-auto p-6">
            <template v-if="selected">
              <div class="flex items-center gap-3">
                <h1 class="text-xl font-bold text-highlighted">
                  {{ selected.collection.name }}
                </h1>
                <UBadge color="neutral" variant="subtle" class="font-mono">
                  {{ selected.collection.count.toLocaleString("en-US") }} documents
                </UBadge>
              </div>

              <div
                class="mt-6 rounded-lg border border-dashed border-default px-6 py-16 text-center text-sm text-muted">
                Documents and filters coming soon.
              </div>
            </template>

            <div v-else class="flex h-full items-center justify-center">
              <div class="text-center">
                <div class="mx-auto flex size-12 items-center justify-center rounded-xl bg-elevated ring ring-default">
                  <UIcon name="i-lucide-folder-tree" class="size-6 text-dimmed" />
                </div>
                <h2 class="mt-4 font-semibold text-highlighted">No collection selected</h2>
                <p class="mt-1 text-sm text-muted">
                  Pick a collection from the sidebar to browse it.
                </p>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>

    <template #fallback>
      <div class="p-6">
        <USkeleton class="h-8 w-64 rounded-lg" />
        <div class="mt-6 flex gap-6">
          <USkeleton class="h-96 w-72 rounded-lg" />
          <USkeleton class="h-96 flex-1 rounded-lg" />
        </div>
      </div>
    </template>
  </ClientOnly>
</template>
