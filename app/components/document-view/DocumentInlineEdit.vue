<script setup lang="ts">
// Editor for a field name or shell-syntax value inside the document tree.
// Enter commits, Escape cancels, Tab asks the caller to commit and move on.
// The caller decides whether a commit is accepted — while invalid, it simply
// keeps this editor mounted.
//
// A textarea, not an input: a long value wraps over as many rows as it needs
// instead of hiding itself in a single sideways-scrolling line. The draft is
// still one logical line — Enter commits, and newlines inside a string arrive
// escaped from the shell text.
const props = withDefaults(
  defineProps<{
    ariaLabel: string;
    invalid?: boolean;
    placeholder?: string;
    title?: string;
    /** Shift+Enter opens a new line. Values may legitimately span several;
     * field names may not, so they leave this off. */
    multiline?: boolean;
    /** Focus (and select) the input when it appears. */
    autofocus?: boolean;
    /** Losing focus commits; the new-field row opts out so moving between
     * its name and value inputs stages nothing. */
    commitOnBlur?: boolean;
  }>(),
  {
    invalid: false,
    placeholder: undefined,
    title: undefined,
    multiline: false,
    autofocus: true,
    commitOnBlur: true,
  },
);

const text = defineModel<string>({ required: true });

const emit = defineEmits<{
  /** Enter, or focus leaving the input. */
  commit: [];
  /** Escape — discard and close. */
  cancel: [];
  /** Tab — commit here and hand the focus on. */
  next: [];
}>();

const input = useTemplateRef("input");

onMounted(() => {
  if (!props.autofocus) return;

  input.value?.focus();
  input.value?.select();
});

/** The longest line sets the width, as static text would; capped so the rest
 * wraps instead of running off the card. */
const width = computed(() => {
  const longestLineLength = text.value
    .split("\n")
    .reduce((longest, line) => Math.max(longest, line.length), 0);

  const contentLength = Math.max(
    longestLineLength,
    props.placeholder?.length ?? 0,
    2,
  );

  return `${Math.min(contentLength + 2, 80)}ch`;
});

/** Borders sit outside scrollHeight, and the box measures border-box. */
const BORDER_HEIGHT_PX = 2;

/** Matches the wrapped text row for row; past the CSS max height the
 * textarea keeps its own scrollbar. */
function fitHeightToContent() {
  const element = input.value;

  if (!element) return;

  element.style.height = "auto";
  element.style.height = `${element.scrollHeight + BORDER_HEIGHT_PX}px`;
}

// Post-flush: the width bound above is already on the element, so the
// measured height reflects how the text actually wraps.
watch(text, fitHeightToContent, { flush: "post" });

onMounted(fitHeightToContent);

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") {
    // The one keystroke that types instead of committing.
    if (props.multiline && event.shiftKey) return;

    event.preventDefault();
    emit("commit");
  } else if (event.key === "Escape") {
    event.preventDefault();
    emit("cancel");
  } else if (event.key === "Tab" && !event.shiftKey) {
    event.preventDefault();
    emit("next");
  }
}

function handleBlur() {
  if (props.commitOnBlur) emit("commit");
}

defineExpose({
  focus: () => {
    input.value?.focus();
    input.value?.select();
  },
});
</script>

<template>
  <textarea ref="input" v-model="text" rows="1" spellcheck="false" autocomplete="off" :aria-label="ariaLabel"
    :aria-invalid="invalid || undefined" :placeholder="placeholder" :title="title" :style="{ width }" :class="[
      'min-h-5 max-h-34 max-w-full resize-none overflow-y-auto rounded-sm border bg-default px-1 py-px font-mono text-xs/4 text-highlighted outline-none',
      invalid
        ? 'border-error focus:ring-1 focus:ring-error'
        : 'border-accented focus:ring-1 focus:ring-primary',
    ]" @keydown="handleKeydown" @blur="handleBlur" />
</template>
