<script setup lang="ts">
import type { ConnectionTestOutcome } from "~/composables/useConnectionTest";

// The verdict of a connection test, wherever one runs. The region is always
// in the DOM so a result announces itself; `testing` is for surfaces with no
// other progress signal — a button spinner already says as much.
withDefaults(
  defineProps<{
    testing?: boolean;
    outcome?: ConnectionTestOutcome;
  }>(),
  { testing: false },
);
</script>

<template>
  <p role="status" class="flex items-start gap-1.5 text-sm empty:hidden">
    <template v-if="testing">
      <UIcon name="i-lucide-loader-circle" class="mt-0.5 size-4 shrink-0 animate-spin text-dimmed"
        aria-hidden="true" />
      <span class="text-muted">Testing the connection…</span>
    </template>

    <template v-else-if="outcome?.status === 'reachable'">
      <UIcon name="i-lucide-plug" class="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
      <span class="text-muted">
        Cluster reachable<template v-if="outcome.serverVersion"> — MongoDB {{ outcome.serverVersion }}</template>.
      </span>
    </template>

    <template v-else-if="outcome">
      <UIcon name="i-lucide-plug-zap" class="mt-0.5 size-4 shrink-0 text-error" aria-hidden="true" />
      <span class="text-error">{{ outcome.message }}</span>
    </template>
  </p>
</template>
