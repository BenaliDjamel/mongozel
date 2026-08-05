<script setup lang="ts">
useHead({
  title: "Mongozel — MongoDB client",
});

const { sortedConnections, remove } = useConnections();

// Connecting checks the cluster before leaving the page; each saved row runs
// its own check, so this only owns the new-connection field.
const { uri, uriError, testing, testOutcome, testConnection, saveAndOpen } =
  useConnectionLauncher();
</script>

<template>
  <main class="mx-auto w-full max-w-3xl px-6 pt-28 pb-16">
    <header class="flex items-center gap-3.5">
      <BrandChip class="size-10.5" />
      <h1 class="text-2xl font-bold tracking-tight text-highlighted">mongozel</h1>
      <p class="ml-1 text-sm text-muted">document database client</p>

      <span class="flex-1" />

      <SettingsModal />
    </header>

    <section class="mt-16">
      <h2 class="font-mono text-xs tracking-[0.22em] text-dimmed uppercase">
        Recent connections
      </h2>

      <ul v-if="sortedConnections.length" class="mt-3 space-y-3">
        <ConnectionRow v-for="connection in sortedConnections" :key="connection.id" :connection="connection"
          @remove="remove(connection.id)" />
      </ul>

      <EmptyState v-else icon="i-lucide-database-zap" title="No recent connections"
        description="Clusters you connect to will show up here. Paste a connection string below to get started."
        heading-level="h3" class="mt-3 rounded-lg border border-dashed border-default px-6 py-12" />
    </section>

    <section class="mt-11">
      <h2 class="font-mono text-xs tracking-[0.22em] text-dimmed uppercase">
        New connection
      </h2>

      <form class="mt-3" @submit.prevent="saveAndOpen">
        <div class="flex items-start gap-2.5">
          <UFormField :error="uriError" class="flex-1">
            <UInput v-model="uri" size="xl" placeholder="mongodb+srv://user:pass@cluster0.example.net"
              aria-label="Connection string" :ui="{ base: 'font-mono' }" class="w-full" />
          </UFormField>
          <!-- Connect checks the cluster too; Test is the check on its own,
               for a string you are not ready to save yet. -->
          <UButton type="button" size="xl" color="neutral" variant="subtle" label="Test" :disabled="testing"
            title="Check the cluster without saving this connection" @click="testConnection" />
          <UButton type="submit" size="xl" label="Connect" :disabled="testing" />
        </div>

        <ConnectionTestResult :testing="testing" :outcome="testOutcome" class="mt-2.5" />
      </form>
    </section>
  </main>
</template>
