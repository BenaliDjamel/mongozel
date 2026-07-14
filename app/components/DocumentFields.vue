<script setup lang="ts">
const props = defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
}>();

/** How many fields a collapsed document shows, as in Compass. */
const INITIAL_FIELDS = 25;

const expanded = ref(false);

const entries = computed(() => Object.entries(props.document));
const visibleEntries = computed(() =>
  expanded.value ? entries.value : entries.value.slice(0, INITIAL_FIELDS),
);
const hiddenCount = computed(() => entries.value.length - INITIAL_FIELDS);
</script>

<template>
  <div class="p-4 font-mono text-xs leading-relaxed">
    <DocumentFieldNode v-for="[name, value] in visibleEntries" :key="name" :name="name" :value="value" />

    <button v-if="hiddenCount > 0" type="button"
      class="mt-2 flex items-center gap-1 text-primary hover:underline" @click="expanded = !expanded">
      <UIcon :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-3.5" />
      {{ expanded ? "Show fewer fields" : `Show ${hiddenCount} more fields` }}
    </button>
  </div>
</template>
