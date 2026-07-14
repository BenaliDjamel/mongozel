<script setup lang="ts">
import { isFilterValid } from "mongodb-query-parser";

const query = defineModel<string>({ required: true });

const emit = defineEmits<{
  find: [];
  reset: [];
}>();

/** Empty input means "match all documents" and is always valid. */
const isValid = computed(() =>
  query.value.trim() ? isFilterValid(query.value) !== false : true,
);

function submit() {
  if (isValid.value) emit("find");
}
</script>

<template>
  <form role="search" aria-label="Filter documents" class="flex items-center gap-2" @submit.prevent="submit">
    <UInput v-model="query" placeholder='{ field: "value" }' aria-label="Query filter"
      :color="isValid ? 'primary' : 'error'" :aria-invalid="!isValid" icon="i-lucide-braces" :ui="{ base: 'font-mono' }"
      class="flex-1" />

    <UButton type="submit" label="Find" :disabled="!isValid" />
    <UButton type="button" label="Reset" color="neutral" variant="subtle" @click="emit('reset')" />
  </form>
</template>
