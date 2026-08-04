<script setup lang="ts">
import type { SavedConnection } from "~/composables/useConnections";

const props = defineProps<{
  connection: SavedConnection;
}>();

defineEmits<{
  connect: [];
  remove: [];
}>();

const dotColor = computed(() => connectionColor(props.connection.host));

const lastUsedIso = computed(() =>
  new Date(props.connection.lastUsedAt).toISOString(),
);
</script>

<template>
  <li
    class="group flex items-center gap-3.5 rounded-lg border border-default bg-elevated px-4.5 py-4 transition-colors hover:border-ink-700">
    <span :class="['size-2.5 shrink-0 rounded-full ring-4', dotColor]" aria-hidden="true" />

    <div class="min-w-0 flex-1">
      <p class="truncate font-semibold text-highlighted">{{ connection.name }}</p>
      <p class="truncate font-mono text-sm text-muted">{{ connection.host }}</p>
    </div>

    <time :datetime="lastUsedIso"
      class="shrink-0 text-right text-sm whitespace-nowrap text-dimmed max-sm:hidden">
      {{ formatRelativeTime(connection.lastUsedAt) }}
    </time>

    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      label="Connect"
      trailing-icon="i-lucide-arrow-right"
      class="transition-colors hover:text-primary hover:ring-primary/60"
      @click="$emit('connect')"
    />

    <UButton
      color="neutral"
      variant="ghost"
      size="xs"
      icon="i-lucide-x"
      :aria-label="`Remove ${connection.name}`"
      class="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      @click="$emit('remove')"
    />
  </li>
</template>
