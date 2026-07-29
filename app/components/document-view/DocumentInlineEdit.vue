<script setup lang="ts">
// One-line editor for a field name or shell-syntax value inside the
// document tree. Enter commits, Escape cancels, Tab asks the caller to
// commit and move on. The caller decides whether a commit is accepted —
// while invalid, it simply keeps this editor mounted.
const props = withDefaults(
  defineProps<{
    ariaLabel: string;
    invalid?: boolean;
    placeholder?: string;
    title?: string;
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

/** Grows with the content like static text; capped so huge values scroll. */
const width = computed(() => {
  const contentLength = Math.max(
    text.value.length,
    props.placeholder?.length ?? 0,
    2,
  );

  return `${Math.min(contentLength + 2, 80)}ch`;
});

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Enter") {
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
  <input ref="input" v-model="text" type="text" spellcheck="false" autocomplete="off" :aria-label="ariaLabel"
    :aria-invalid="invalid || undefined" :placeholder="placeholder" :title="title" :style="{ width }" :class="[
      'h-5 rounded-sm border bg-default px-1 font-mono text-xs text-highlighted outline-none',
      invalid
        ? 'border-error focus:ring-1 focus:ring-error'
        : 'border-accented focus:ring-1 focus:ring-primary',
    ]" @keydown="handleKeydown" @blur="handleBlur" />
</template>
