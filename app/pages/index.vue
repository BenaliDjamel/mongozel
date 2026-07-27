<script setup lang="ts">
import type { SavedConnection } from "~/composables/useConnections";

useHead({
  title: "Mongozel — MongoDB client",
});

const { sortedConnections, save, touch, remove } = useConnections();

const uri = ref("");
const uriError = ref<string | undefined>(undefined);

// The details page does the actual connecting and reports errors there.
function connectTo(connection: SavedConnection) {
  touch(connection.id);

  navigateTo(`/connections/${connection.id}`);
}

function saveAndConnect() {
  uriError.value = undefined;

  if (!uri.value.trim()) {
    uriError.value = "Enter a connection string.";

    return;
  }

  const result = save(uri.value);

  if (!result.ok) {
    uriError.value = result.error;

    return;
  }

  uri.value = "";
  connectTo(result.connection);
}
</script>

<template>
  <main class="mx-auto w-full max-w-3xl px-6 pt-24 pb-16">
    <header class="flex items-center gap-3">
      <div
        class="flex size-10 items-center justify-center rounded-xl bg-sky-300 font-mono text-lg font-bold text-slate-900">
        { }
      </div>
      <h1 class="text-2xl font-bold text-highlighted">mongozel</h1>
      <p class="ml-1 text-sm text-muted">document database client</p>

      <span class="flex-1" />

      <ClientOnly>
        <SettingsModal />
      </ClientOnly>
    </header>

    <section class="mt-12">
      <h2 class="font-mono text-xs tracking-[0.25em] text-dimmed uppercase">
        Recent connections
      </h2>

      <ClientOnly>
        <ul v-if="sortedConnections.length"
          class="mt-4 divide-y divide-default rounded-lg border border-default bg-elevated/40">
          <ConnectionRow v-for="connection in sortedConnections" :key="connection.id" :connection="connection"
            @connect="connectTo(connection)" @remove="remove(connection.id)" />
        </ul>

        <EmptyState v-else icon="i-lucide-database-zap" title="No recent connections"
          description="Clusters you connect to will show up here. Paste a connection string below to get started."
          heading-level="h3" class="mt-4 rounded-lg border border-dashed border-default px-6 py-12" />

        <template #fallback>
          <div role="status" aria-label="Loading recent connections" class="mt-4 space-y-3">
            <USkeleton v-for="i in 3" :key="i" class="h-16 w-full rounded-lg" />
          </div>
        </template>
      </ClientOnly>
    </section>

    <section class="mt-10">
      <h2 class="font-mono text-xs tracking-[0.25em] text-dimmed uppercase">
        New connection
      </h2>

      <div class="mt-4 flex items-start gap-3">
        <UFormField :error="uriError" class="flex-1">
          <UInput v-model="uri" size="xl" placeholder="mongodb+srv://user:pass@cluster0.example.net"
            aria-label="Connection string" :ui="{ base: 'font-mono' }" class="w-full"
            @keydown.enter="saveAndConnect" />
        </UFormField>
        <UButton size="xl" label="Connect" @click="saveAndConnect" />
      </div>
    </section>
  </main>
</template>
