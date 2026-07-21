<script setup lang="ts">
const props = defineProps<{
  /** One document in relaxed EJSON form ({$oid}, {$date}, ...). */
  document: Record<string, unknown>;
}>();

/** How many fields a collapsed document shows, as in Compass. */
const INITIAL_FIELD_COUNT = 25;

const allFieldsShown = ref(false);

const fieldEntries = computed(() => Object.entries(props.document));

const visibleFieldEntries = computed(() =>
  allFieldsShown.value
    ? fieldEntries.value
    : fieldEntries.value.slice(0, INITIAL_FIELD_COUNT),
);

const hiddenFieldCount = computed(
  () => fieldEntries.value.length - INITIAL_FIELD_COUNT,
);
</script>

<template>
  <div class="p-4 font-mono text-xs leading-relaxed">
    <DocumentFieldNode v-for="[name, value] in visibleFieldEntries" :key="name" :name="name" :value="value"
      :path="name" />

    <button v-if="hiddenFieldCount > 0" type="button" :aria-expanded="allFieldsShown"
      class="mt-2 flex items-center gap-1 text-primary hover:underline" @click="allFieldsShown = !allFieldsShown">
      <UIcon :name="allFieldsShown ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-3.5" />
      {{ allFieldsShown ? "Show fewer fields" : `Show ${hiddenFieldCount} more fields` }}
    </button>
  </div>
</template>
