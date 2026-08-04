<script setup lang="ts">
useHead({
  title: "Mongozel — MongoDB client",
});

const { sortedConnections, remove } = useConnections();

// The connection page does the actual connecting and reports errors there.
const { uri, uriError, open: openConnection, saveAndOpen } =
  useConnectionLauncher();
</script>

<template>
  <main class="mx-auto w-full max-w-3xl px-6 pt-28 pb-16">
    <header class="flex items-center gap-3.5">
      <BrandChip class="size-10.5" />
      <h1 class="text-2xl font-bold tracking-tight text-highlighted">mongozel</h1>
      <p class="ml-1 text-sm text-muted">document database client</p>

      <span class="flex-1" />

      <ClientOnly>
        <SettingsModal />
      </ClientOnly>
    </header>

    <section class="mt-16">
      <h2 class="font-mono text-xs tracking-[0.22em] text-dimmed uppercase">
        Recent connections
      </h2>

      <ClientOnly>
        <ul v-if="sortedConnections.length" class="mt-3 space-y-3">
          <ConnectionRow v-for="connection in sortedConnections" :key="connection.id" :connection="connection"
            @connect="openConnection(connection.id)" @remove="remove(connection.id)" />
        </ul>

        <EmptyState v-else icon="i-lucide-database-zap" title="No recent connections"
          description="Clusters you connect to will show up here. Paste a connection string below to get started."
          heading-level="h3" class="mt-3 rounded-lg border border-dashed border-default px-6 py-12" />

        <template #fallback>
          <div role="status" aria-label="Loading recent connections" class="mt-3 space-y-3">
            <USkeleton v-for="i in 3" :key="i" class="h-18 w-full rounded-lg" />
          </div>
        </template>
      </ClientOnly>
    </section>

    <section class="mt-11">
      <h2 class="font-mono text-xs tracking-[0.22em] text-dimmed uppercase">
        New connection
      </h2>

      <form class="mt-3 flex items-start gap-2.5" @submit.prevent="saveAndOpen">
        <UFormField :error="uriError" class="flex-1">
          <UInput v-model="uri" size="xl" placeholder="mongodb+srv://user:pass@cluster0.example.net"
            aria-label="Connection string" :ui="{ base: 'font-mono' }" class="w-full" />
        </UFormField>
        <UButton type="submit" size="xl" label="Connect" />
      </form>
    </section>
  </main>
</template>
