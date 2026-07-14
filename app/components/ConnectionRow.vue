<script setup lang="ts">
import type { SavedConnection } from "~/composables/useConnections";

const props = defineProps<{
  connection: SavedConnection;
}>();

defineEmits<{
  connect: [];
  remove: [];
}>();

// Full class strings so the Tailwind compiler sees them.
const DOT_COLORS = [
  "bg-sky-400 ring-sky-400/20",
  "bg-emerald-400 ring-emerald-400/20",
  "bg-amber-400 ring-amber-400/20",
  "bg-rose-400 ring-rose-400/20",
  "bg-violet-400 ring-violet-400/20",
  "bg-cyan-400 ring-cyan-400/20",
  "bg-lime-400 ring-lime-400/20",
  "bg-orange-400 ring-orange-400/20",
] as const;

/** Stable per-connection color: same host always hashes to the same palette entry. */
const dotColor = computed(() => {
  let hash = 0;

  for (const character of props.connection.host) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return DOT_COLORS[hash % DOT_COLORS.length];
});

const lastUsedIso = computed(() =>
  new Date(props.connection.lastUsedAt).toISOString(),
);
</script>

<template>
  <li class="group flex items-center gap-4 px-5 py-4">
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
