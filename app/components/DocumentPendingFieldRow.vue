<script setup lang="ts">
// The staged "new field" row of the tree, rendered where the entry will
// land. Enter commits both parts into the draft; Escape or the row's
// cancel button discards it. Array containers only ask for a value.
const props = defineProps<{
  /** Indentation level, matching the sibling rows around it. */
  depth: number;
}>();

const session = useDocumentEditSession();

const position = computed(() => session?.pendingAdd.value);

const nameText = ref("");

// A ready-made empty string, selected on focus: Enter commits it as-is,
// typing replaces it — the caret never has to deal with the quotes.
const valueText = ref('""');

const commitAttempted = ref(false);

const trimmedName = computed(() => nameText.value.trim());

const nameTaken = computed(() => {
  if (!session || !position.value || position.value.containerIsArray) {
    return false;
  }

  return (
    trimmedName.value !== "" &&
    !session.isNameAvailable(position.value.containerPath, trimmedName.value)
  );
});

/** The empty-name ring only appears once a commit was tried, so a fresh
 * row does not open with an error on it. */
const nameInvalid = computed(
  () =>
    nameTaken.value || (commitAttempted.value && trimmedName.value === ""),
);

const parsedValue = computed(() => parseShellValue(valueText.value));

/** Live BSON type of the staged value; undefined while it does not parse. */
const stagedTypeName = computed(() =>
  parsedValue.value ? ejsonTypeName(parsedValue.value.value) : undefined,
);

const valueInvalid = computed(
  () => commitAttempted.value && parsedValue.value === undefined,
);

const valueEditor = useTemplateRef("valueEditor");

function commit() {
  if (!session || !position.value) return;

  commitAttempted.value = true;

  const needsName = !position.value.containerIsArray;

  if (needsName && (trimmedName.value === "" || nameTaken.value)) return;
  if (!parsedValue.value) return;

  session.commitAdd(
    needsName ? trimmedName.value : undefined,
    parsedValue.value.value,
  );
}

function cancel() {
  session?.cancelAdd();
}

function focusValue() {
  valueEditor.value?.focus();
}
</script>

<template>
  <div v-if="session && position" class="flex items-start">
    <div class="flex w-11 shrink-0 items-center justify-end pr-1">
      <button type="button" aria-label="Discard new field" title="Discard new field"
        class="flex size-5 cursor-pointer items-center justify-center rounded text-dimmed hover:bg-elevated hover:text-highlighted"
        @click="cancel">
        <UIcon name="i-lucide-x" class="size-3.5" />
      </button>
    </div>

    <div class="flex min-w-0 flex-1 items-start gap-1.5" :style="{ paddingLeft: `${props.depth}rem` }">
      <span class="size-3.5 shrink-0" aria-hidden="true" />

      <template v-if="!position.containerIsArray">
        <DocumentInlineEdit v-model="nameText" :invalid="nameInvalid" ariaLabel="New field name" placeholder="field"
          :commit-on-blur="false" :title="nameTaken ? 'A sibling field already has this name' : undefined"
          @commit="commit" @cancel="cancel" @next="focusValue" />
        <span class="shrink-0 text-doc-key">:</span>
      </template>

      <DocumentInlineEdit ref="valueEditor" v-model="valueText" :invalid="valueInvalid"
        :ariaLabel="position.containerIsArray ? 'New item value' : 'New field value'"
        title="Shell syntax: 'text', 42, true, ObjectId('…')" :autofocus="position.containerIsArray"
        :commit-on-blur="false" @commit="commit" @cancel="cancel" @next="commit" />

      <!-- "—" while the value does not parse, so the row never jumps. -->
      <span title="New value type" class="ml-auto shrink-0 pl-3 font-mono text-[10px] leading-5 text-dimmed">
        {{ stagedTypeName ?? "—" }}
      </span>
    </div>
  </div>
</template>
