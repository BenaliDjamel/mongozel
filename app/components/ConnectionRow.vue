<script setup lang="ts">
import type { SavedConnection } from "~/composables/useConnections";

defineProps<{
  connection: SavedConnection;
  connecting?: boolean;
}>();

defineEmits<{
  connect: [];
  remove: [];
}>();
</script>

<template>
  <div class="group flex items-center gap-4 px-5 py-4">
    <span class="size-2.5 shrink-0 rounded-full bg-sky-400 ring-4 ring-sky-400/20" />

    <div class="min-w-0 flex-1">
      <p class="truncate font-semibold text-highlighted">{{ connection.name }}</p>
      <p class="truncate font-mono text-sm text-muted">{{ connection.host }}</p>
    </div>

    <span class="shrink-0 text-right text-sm whitespace-nowrap text-dimmed max-sm:hidden">
      {{ formatRelativeTime(connection.lastUsedAt) }}
    </span>

    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      label="Connect"
      trailing-icon="i-lucide-arrow-right"
      :loading="connecting"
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
  </div>
</template>
