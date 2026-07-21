<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    name: string;
    /** Relaxed-EJSON value ({$oid}, {$date}, plain object/array, scalar). */
    value: unknown;
    /** Dot path from the document root; array elements use their index. */
    path: string;
    depth?: number;
  }>(),
  { depth: 0 },
);

const expanded = useDocumentTreeExpansion();

const expandable = computed(() => isExpandableEjson(props.value));
const display = computed(() => displayEjsonValue(props.value));

/** Long scalar values collapse to this many characters, as in Compass. */
const VALUE_PREVIEW_LENGTH = 120;

const fullValueShown = ref(false);

const valueIsTruncatable = computed(
  () => !expandable.value && display.value.text.length > VALUE_PREVIEW_LENGTH,
);

const valueText = computed(() => {
  if (!valueIsTruncatable.value || fullValueShown.value) {
    return display.value.text;
  }

  const preview = display.value.text.slice(0, VALUE_PREVIEW_LENGTH);

  // A truncated string keeps its closing quote, so it still reads as one.
  return display.value.text.startsWith('"') ? `${preview}…"` : `${preview}…`;
});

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
  <!-- data-field-path feeds the card's context menu (copy field/path). -->
  <div :data-field-path="path">
    <button v-if="expandable" type="button" :aria-expanded="expanded"
      class="flex w-full items-start gap-1.5 rounded text-left hover:bg-elevated/60"
      :style="{ paddingLeft: `${depth}rem` }" @click="toggle">
      <UIcon :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        class="mt-0.5 size-3.5 shrink-0 text-dimmed" />
      <span class="shrink-0 text-doc-key">{{ name }} :</span>
      <span :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ display.text }}</span>
    </button>

    <div v-else class="flex items-start gap-1.5" :style="{ paddingLeft: `${depth}rem` }">
      <span class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="shrink-0 text-doc-key">{{ name }} :</span>
      <!-- The toggle lives inside the value span, so it flows right after the
           last character instead of floating at the card's right edge. -->
      <span :class="display.colorClass" class="break-all whitespace-pre-wrap">{{ valueText
        }}<button v-if="valueIsTruncatable" type="button" :aria-expanded="fullValueShown"
          :aria-label="`${fullValueShown ? 'Show less of' : 'Show full'} ${name} value`"
          :title="fullValueShown ? 'Show less' : `Show all ${formatNumber(display.text.length)} characters`"
          class="ms-1.5 inline-flex h-4 items-center rounded-sm bg-elevated px-1.5 align-text-bottom text-dimmed transition-colors hover:bg-accented hover:text-highlighted"
          @click="fullValueShown = !fullValueShown">
          <UIcon :name="fullValueShown ? 'i-lucide-chevron-up' : 'i-lucide-ellipsis'" class="size-3" />
        </button></span>
    </div>

    <template v-if="expanded">
      <DocumentFieldNode v-for="[childName, childValue] in childEntries" :key="childName" :name="childName"
        :value="childValue" :path="`${path}.${childName}`" :depth="depth + 1" />
    </template>
  </div>
</template>
