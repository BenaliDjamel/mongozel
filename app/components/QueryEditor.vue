<script setup lang="ts">
import type { QueryTokenType } from "~/utils/query-highlight";

// A syntax-highlighted query field, since a textarea cannot color its own
// text: the real textarea types with transparent text (caret and selection
// stay visible) over an aligned layer that paints the same text in color.
const model = defineModel<string>({ required: true });

const props = defineProps<{
  invalid?: boolean;
  placeholder?: string;
  /** Height the editor stops growing at; taller content scrolls. */
  maxHeightPx?: number;
}>();

// Attrs (aria-*, title, event handlers) belong on the textarea, not the wrapper.
defineOptions({ inheritAttrs: false });

// Same theme-aware tokens as the document trees (main.css), so the query
// reads in the language it filters.
const TOKEN_COLORS: Record<QueryTokenType, string> = {
  key: "text-doc-key",
  operator: "text-doc-boolean",
  string: "text-doc-string",
  number: "text-doc-number",
  constructor: "text-doc-object-id",
  keyword: "text-doc-boolean",
  punctuation: "text-dimmed",
  plain: "text-toned",
};

/** Both layers must render text identically, or colors drift off the caret. */
const SHARED_TEXT_CLASSES =
  "px-3 py-2 pr-10 font-mono text-sm leading-5 break-words whitespace-pre-wrap";

const DEFAULT_MAX_HEIGHT_PX = 176; // ~8 lines

const textarea = useTemplateRef<HTMLTextAreaElement>("textarea");
const highlightLayer = useTemplateRef<HTMLElement>("highlightLayer");

const tokens = computed(() => tokenizeQuery(model.value));

function resizeToContent() {
  const element = textarea.value;
  if (!element) return;

  const maxHeight = props.maxHeightPx ?? DEFAULT_MAX_HEIGHT_PX;

  element.style.height = "auto";

  // A hidden editor (mounted inside a display:none subtree) measures 0 —
  // keep the natural height instead of locking in a squashed box.
  if (element.scrollHeight === 0) return;

  element.style.height = `${Math.min(element.scrollHeight, maxHeight)}px`;
}

function syncScroll() {
  if (!textarea.value || !highlightLayer.value) return;

  highlightLayer.value.scrollTop = textarea.value.scrollTop;
  highlightLayer.value.scrollLeft = textarea.value.scrollLeft;
}

onMounted(resizeToContent);

watch(model, async () => {
  await nextTick();
  resizeToContent();
  syncScroll();
});

defineExpose({ textareaRef: textarea });
</script>

<template>
  <div :class="[
    'relative w-full rounded-md bg-default ring ring-inset transition-colors',
    invalid
      ? 'ring-error focus-within:ring-2'
      : 'ring-accented focus-within:ring-2 focus-within:ring-primary',
  ]">
    <div ref="highlightLayer" aria-hidden="true"
      :class="['pointer-events-none absolute inset-0 overflow-hidden', SHARED_TEXT_CLASSES]">
      <span v-for="(token, index) in tokens" :key="index" :class="TOKEN_COLORS[token.type]">{{ token.text }}</span>
      <!-- A trailing newline collapses in a div but not in a textarea. -->
      <span v-if="model.endsWith('\n')">&#8203;</span>
    </div>

    <textarea ref="textarea" v-model="model" rows="1" :placeholder="placeholder" v-bind="$attrs"
      :class="['relative block w-full resize-none bg-transparent text-transparent placeholder:text-dimmed focus:outline-none', SHARED_TEXT_CLASSES]"
      style="caret-color: var(--ui-text-highlighted)" @scroll="syncScroll" />
  </div>
</template>
