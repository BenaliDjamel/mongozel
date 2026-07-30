<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    /** Property name; absent for the root document and array elements. */
    name?: string;
    /** Relaxed-EJSON value ({$oid}, {$date}, plain object/array, scalar). */
    value: unknown;
    /** Dot path from the document root; "" for the root itself. */
    path: string;
    depth?: number;
    /** Last entry of its container — no trailing comma. */
    last?: boolean;
    /** Only the root starts open; everything nested starts collapsed. */
    defaultExpanded?: boolean;
  }>(),
  { name: undefined, depth: 0, last: true, defaultExpanded: false },
);

const expanded = useDocumentTreeExpansion(() => props.defaultExpanded);

const entryCount = computed(() => {
  if (!isExpandableEjson(props.value)) return 0;

  return Array.isArray(props.value)
    ? props.value.length
    : Object.keys(props.value as object).length;
});

/** Empty containers render inline as {} / [] instead of toggling. */
const expandable = computed(() => entryCount.value > 0);

const isArray = computed(() => Array.isArray(props.value));
const openBracket = computed(() => (isArray.value ? "[" : "{"));
const closeBracket = computed(() => (isArray.value ? "]" : "}"));

/** JSON-quoted key, with its separator: `"name": `. */
const keyText = computed(() =>
  props.name === undefined ? undefined : `${JSON.stringify(props.name)}: `,
);

const leaf = computed(() =>
  expandable.value ? undefined : displayEjsonJsonLeaf(props.value),
);

const summary = computed(() =>
  formatCount(entryCount.value, isArray.value ? "item" : "field"),
);

const childEntries = computed(() =>
  expanded.value && expandable.value ? ejsonChildEntries(props.value) : [],
);
</script>

<template>
  <!-- Leaf: scalar, empty container or one-line BSON wrapper ({$oid}, ...).
       data-field-path feeds the card's context menu (copy field/path). -->
  <div v-if="!expandable" :data-field-path="path" class="flex items-start gap-1.5"
    :style="{ paddingLeft: `${depth}rem` }">
    <span class="size-3.5 shrink-0" aria-hidden="true" />
    <span class="break-all whitespace-pre-wrap"><span v-if="keyText" class="text-doc-key">{{ keyText
        }}</span><span :class="leaf?.colorClass">{{ leaf?.text }}</span><template v-if="!last">,</template></span>
  </div>

  <div v-else :data-field-path="path">
    <!-- The whole opening line toggles, as in the field-list view. -->
    <button type="button" :aria-expanded="expanded" :title="expanded ? 'Collapse' : `Expand — ${summary}`"
      class="flex w-full items-start gap-1.5 rounded text-left hover:bg-elevated/60"
      :style="{ paddingLeft: `${depth}rem` }" @click="expanded = !expanded">
      <UIcon :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        class="mt-0.5 size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
      <span class="break-all whitespace-pre-wrap"><span v-if="keyText" class="text-doc-key">{{ keyText
          }}</span>{{ openBracket }}<template v-if="!expanded"><span class="text-dimmed"> … </span>{{ closeBracket
          }}<template v-if="!last">,</template></template></span>
    </button>

    <template v-if="expanded">
      <DocumentJsonNode v-for="child in childEntries" :key="child.key" :name="child.name" :value="child.value"
        :path="path ? `${path}.${child.key}` : child.key" :depth="depth + 1" :last="child.last" />

      <div class="flex items-start gap-1.5" :style="{ paddingLeft: `${depth}rem` }">
        <span class="size-3.5 shrink-0" aria-hidden="true" />
        <span>{{ closeBracket }}<template v-if="!last">,</template></span>
      </div>
    </template>
  </div>
</template>
