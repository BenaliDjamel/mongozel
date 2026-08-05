<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

// The sidebar's identity header, doubling as the connection picker: which
// cluster is open, every other saved one a click away, and a way to add one
// without going back to the home page.
const props = defineProps<{
  /** Connection whose workspace is open. */
  connectionId: string;
  /** Health derived from the page's databases fetch — never hardcoded here. */
  health: { dotClass: string; label: string };
}>();

const { sortedConnections } = useConnections();
// Switching goes straight there: the target workspace reports its own
// connection failure, with the retry next to it.
const { open: openConnection } = useConnectionOpener();
const { disconnecting, disconnect } = useConnectionDisconnect();

const activeConnection = computed(() =>
  sortedConnections.value.find(
    (connection) => connection.id === props.connectionId,
  ),
);

const newConnectionOpen = ref(false);

// A workspace reached while its connection is closed — a pasted collection URL
// — has nothing left to disconnect from.
const canDisconnect = computed(
  () => !!activeConnection.value && !activeConnection.value.disconnected,
);

function disconnectActive() {
  const target = activeConnection.value;

  if (target) disconnect(target);
}

// Inferred, not annotated: the menu derives its `#connection-*` slot types
// from the literal `slot` values, which a DropdownMenuItem[][] annotation
// would widen away.
const items = computed(() => [
  sortedConnections.value.map((connection) => ({
    label: connection.name,
    description: connection.host,
    slot: "connection" as const,
    // Extra keys reach the slots as-is; the menu ignores what it cannot use.
    host: connection.host,
    active: connection.id === props.connectionId,
    onSelect: () => openConnection(connection.id),
  })),
  [
    {
      label: "New connection…",
      icon: "i-lucide-plus",
      onSelect: () => {
        newConnectionOpen.value = true;
      },
    },
    {
      label: "All connections",
      icon: "i-lucide-list",
      to: "/",
    },
  ],
  [
    {
      label: "Disconnect",
      icon: "i-lucide-unplug",
      color: "error" as const,
      disabled: disconnecting.value || !canDisconnect.value,
      onSelect: disconnectActive,
    },
  ],
] satisfies DropdownMenuItem[][]);
</script>

<template>
  <div>
    <UDropdownMenu :items="items" :ui="{ content: 'min-w-72' }">
      <button type="button"
        :aria-label="`Connection ${activeConnection?.name ?? ''} (${health.label}) — switch connection`"
        title="Switch connection"
        class="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-elevated/60">
        <span aria-hidden="true"
          class="flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/15 text-primary">
          <BrandMark :vein="false" class="size-4" />
        </span>

        <span class="flex min-w-0 flex-1 flex-col">
          <span class="truncate text-sm font-semibold text-highlighted">{{ activeConnection?.name }}</span>
          <span class="flex items-center gap-1.5 text-xs text-dimmed">
            <span aria-hidden="true" :class="['size-1.5 rounded-full', health.dotClass]" />
            {{ health.label }}
          </span>
        </span>

        <UIcon name="i-lucide-chevrons-up-down" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
      </button>

      <template #connection-leading="{ item }">
        <span aria-hidden="true" :class="['size-2 shrink-0 rounded-full ring-4', connectionColor(item.host)]" />
      </template>

      <template #connection-trailing="{ item }">
        <span v-if="item.active" class="ms-auto flex items-center">
          <UIcon name="i-lucide-check" class="size-4 text-primary" aria-hidden="true" />
          <span class="sr-only">currently open</span>
        </span>
      </template>
    </UDropdownMenu>

    <NewConnectionModal v-model:open="newConnectionOpen" />
  </div>
</template>
