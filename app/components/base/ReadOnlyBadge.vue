<script setup lang="ts">
// The read-only indicator, shown in the documents toolbar (chip) and the
// workspace status bar (plain). One component so the label and warning
// treatment cannot drift between the two placements.
withDefaults(
  defineProps<{
    variant?: "chip" | "plain";
  }>(),
  { variant: "chip" },
);
</script>

<template>
  <span :class="[
    'font-mono text-[11px] tracking-[0.08em] text-warning',
    variant === 'chip' && 'rounded-md border border-warning/35 bg-warning/10 px-3 py-1.5',
  ]">
    READ-ONLY
  </span>
</template>
