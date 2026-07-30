<script setup lang="ts">
// Icon-only button of the field tree's edit gutter (delete, add, discard).
// aria-label, title and the click handler fall through as attrs; delete-like
// actions tint red on hover via `danger`.
withDefaults(defineProps<{ icon: string; danger?: boolean }>(), {
  danger: false,
});
</script>

<template>
  <button type="button" :class="[
    'flex size-5 items-center justify-center rounded text-dimmed hover:bg-elevated',
    danger ? 'hover:text-error' : 'hover:text-highlighted',
  ]">
    <UIcon :name="icon" class="size-3.5" aria-hidden="true" />
  </button>
</template>
