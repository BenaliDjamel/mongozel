<script setup lang="ts">
defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
}>();
</script>

<template>
  <!-- text-toned covers the JSON punctuation; keys and values recolor. -->
  <div class="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-toned">
    <DocumentJsonNode :value="document" path="" default-expanded />
  </div>
</template>
