<script setup lang="ts">
// BSON type readout at the end of an edit row. Renders "—" while the staged
// text does not parse, so the row never jumps between states.
defineProps<{
  typeName?: string;
  /** Tooltip naming what the type belongs to, e.g. "level type". */
  label: string;
}>();
</script>

<template>
  <span :title="label" class="ml-auto shrink-0 pl-3 font-mono text-[10px] leading-5 text-dimmed">
    {{ typeName ?? "—" }}
  </span>
</template>
