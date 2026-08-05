<script setup lang="ts">
defineProps<{
  hasPrevious: boolean;
  hasNext: boolean;
}>();

defineEmits<{
  previous: [];
  next: [];
}>();
</script>

<template>
  <UButtonGroup size="sm">
    <UButton icon="i-lucide-chevron-left" color="neutral" variant="outline" aria-label="Previous page"
      :disabled="!hasPrevious" @click="$emit('previous')" />
    <UButton icon="i-lucide-chevron-right" color="neutral" variant="outline" aria-label="Next page"
      :disabled="!hasNext" @click="$emit('next')" />
  </UButtonGroup>
</template>
