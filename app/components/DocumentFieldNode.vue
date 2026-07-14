<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    name: string;
    /** Relaxed-EJSON value ({$oid}, {$date}, plain object/array, scalar). */
    value: unknown;
    depth?: number;
  }>(),
  { depth: 0 },
);

const expanded = ref(false);

const expandable = computed(() => isExpandableEjson(props.value));
const display = computed(() => displayEjsonValue(props.value));

/** Child entries; array indices become names, as in Compass ("0:", "1:"). */
const childEntries = computed<[string, unknown][]>(() => {
  if (!expanded.value || !expandable.value) return [];

  if (Array.isArray(props.value)) {
    return props.value.map((item, index) => [String(index), item]);
  }

  return Object.entries(props.value as Record<string, unknown>);
});

function toggle() {
  expanded.value = !expanded.value;
}
</script>

<template>
  <div>
    <button v-if="expandable" type="button" :aria-expanded="expanded"
      class="flex w-full items-start gap-1.5 rounded text-left hover:bg-elevated/60"
      :style="{ paddingLeft: `${depth}rem` }" @click="toggle">
      <UIcon :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
      <span class="shrink-0 font-semibold text-highlighted">{{ name }} :</span>
      <span :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ display.text }}</span>
    </button>

    <div v-else class="flex items-start gap-1.5" :style="{ paddingLeft: `${depth}rem` }">
      <span class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="shrink-0 font-semibold text-highlighted">{{ name }} :</span>
      <span :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ display.text }}</span>
    </div>

    <template v-if="expanded">
      <DocumentFieldNode v-for="[childName, childValue] in childEntries" :key="childName" :name="childName"
        :value="childValue" :depth="depth + 1" />
    </template>
  </div>
</template>
