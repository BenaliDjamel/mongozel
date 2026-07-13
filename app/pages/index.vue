<script setup lang="ts">
import type { SavedConnection } from "~/composables/useConnections";

useHead({
  title: "Mongozel — MongoDB client",
});

const { sortedConnections, save, touch, remove } = useConnections();
const toast = useToast();

const uri = ref("");
const uriError = ref<string | undefined>(undefined);
const connectingId = ref<string | null>(null);

function connectTo(conn: SavedConnection) {
  if (connectingId.value) return;
  connectingId.value = conn.id;
  // Simulated connection — this is a prototype without a real driver behind it.
  setTimeout(() => {
    touch(conn.id);
    connectingId.value = null;
    toast.add({
      title: `Connected to ${conn.name}`,
      description: conn.host,
      color: "success",
      icon: "i-lucide-plug-zap",
    });

    navigateTo(`/connections/${conn.id}`);
  }, 900);
}

function connectNew() {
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
    </header>

    <section class="mt-12">
      <h2 class="font-mono text-xs tracking-[0.25em] text-dimmed uppercase">
        Recent connections
      </h2>

      <ClientOnly>
        <div v-if="sortedConnections.length"
          class="mt-4 divide-y divide-default rounded-lg border border-default bg-elevated/40">
          <ConnectionRow v-for="conn in sortedConnections" :key="conn.id" :connection="conn"
            :connecting="connectingId === conn.id" @connect="connectTo(conn)" @remove="remove(conn.id)" />
        </div>

        <ConnectionsEmptyState v-else class="mt-4" />

        <template #fallback>
          <div class="mt-4 space-y-3">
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
            :ui="{ base: 'font-mono' }" class="w-full" @keydown.enter="connectNew" />
        </UFormField>
        <UButton size="xl" label="Connect" @click="connectNew" />
      </div>

    </section>
  </main>
</template>
