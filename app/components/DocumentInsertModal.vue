<script setup lang="ts">
import type { InsertDocumentRequest } from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";
import type { QueryField } from "~/utils/query-shortcuts";

// One dialog for both ways a document is authored: from scratch (no source)
// or as an adjusted copy of an existing one. Either way the result is an
// insert, seeded with a fresh _id.
const props = defineProps<{
  /** Clone source in relaxed EJSON form; absent for a blank insert. */
  sourceDocument?: Record<string, unknown>;
  /** Known fields of the collection: autocomplete, and the insert skeleton. */
  fields: QueryField[];
  uri: string;
  db: string;
  collection: string;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** The document was inserted; the document list is stale. */
  saved: [];
}>();

const toast = useToast();

const isClone = computed(() => props.sourceDocument !== undefined);

const text = ref("");
const saveError = ref<string>();
const saving = ref(false);

const editor = useTemplateRef("editor");

const fieldPaths = computed(() => props.fields.map((field) => field.path));

// Every opening starts fresh: a clone of the source, or the collection's
// skeleton with the first value selected so typing fills it right away.
watch(open, async (isOpen) => {
  if (!isOpen) return;

  text.value = props.sourceDocument
    ? cloneDocumentText(props.sourceDocument)
    : newDocumentText(props.fields);
  saveError.value = undefined;

  await nextTick();
  const textarea = editor.value?.textareaRef;
  if (!textarea) return;

  textarea.focus();

  if (!isClone.value) selectFirstSkeletonValue(textarea);
});

/** Skeleton documents open ready to fill: the first field's placeholder is
 * selected; with no known fields, the caret parks after the fresh _id. */
function selectFirstSkeletonValue(textarea: HTMLTextAreaElement) {
  const firstFieldPath = props.fields.find(
    (field) => field.path !== "_id" && !field.path.includes("."),
  )?.path;
  const range = firstFieldPath
    ? fieldValueRangeIn(text.value, firstFieldPath)
    : undefined;

  if (range) {
    textarea.setSelectionRange(range.start, range.end);
    return;
  }

  const caret = text.value.lastIndexOf(")") + 1;
  textarea.setSelectionRange(caret, caret);
}

// The document is an object literal in the query bar's grammar, so its
// normalizer doubles as the validator; "" (empty input) is not a document.
const normalizedDocument = computed(() => normalizeQueryFilter(text.value));
const canSave = computed(() => !!normalizedDocument.value);

async function save() {
  const documentText = normalizedDocument.value;

  if (!documentText || saving.value) return;

  saving.value = true;
  saveError.value = undefined;

  try {
    const { insertedId } = await $fetch("/api/documents/insert", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        document: documentText,
      } satisfies InsertDocumentRequest,
    });

    open.value = false;
    emit("saved");
    toast.add({
      title: isClone.value ? "Document cloned" : "Document inserted",
      description: `_id: ${insertedId}`,
      icon: isClone.value ? "i-lucide-copy-plus" : "i-lucide-plus",
      color: "success",
    });
  } catch (error) {
    // Parse errors, duplicate keys, ... — shown in place, the modal stays.
    saveError.value = fetchErrorMessage(error as FetchErrorLike);
    selectRejectedField(saveError.value);
  } finally {
    saving.value = false;
  }
}

/**
 * A duplicate-key rejection names the offending field; select its value in
 * the editor so the culprit is unmissable among look-alike fields (a real
 * user changed reel_email and kept email, then read "duplicate key" as a
 * bug).
 */
function selectRejectedField(message: string) {
  const field = duplicateKeyFieldOf(message);
  if (!field) return;

  const range = fieldValueRangeIn(text.value, field);
  const textarea = editor.value?.textareaRef;
  if (!range || !textarea) return;

  textarea.focus();
  textarea.setSelectionRange(range.start, range.end);

  // Scroll the selection into the editor's view; 20px matches leading-5.
  const lineIndex = text.value.slice(0, range.start).split("\n").length - 1;
  textarea.scrollTop = Math.max(0, lineIndex * 20 - textarea.clientHeight / 2);
}

function handleEditorKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return; // autocomplete accepted a suggestion

  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    save();
  }
}

function close() {
  open.value = false;
}

/** Escape with the suggestion list open dismisses the list, not the dialog. */
function handleEscapeKeyDown(event: KeyboardEvent) {
  if (editor.value?.suggestionsOpen) event.preventDefault();
}
</script>

<template>
  <UModal v-model:open="open" :title="isClone ? 'Clone document' : 'Insert document'"
    :description="isClone
      ? 'Adjust the copy before saving. A fresh _id was generated — keep it, or set your own.'
      : 'Pre-filled from the collection\'s known fields — set the values. A fresh _id was generated.'"
    :content="{ onEscapeKeyDown: handleEscapeKeyDown }">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="saveError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not save the document" :description="saveError" />

        <ShellObjectEditor ref="editor" v-model="text" :field-paths="fieldPaths" :invalid="!canSave"
          :max-height-px="400" :ariaLabel="isClone ? 'Cloned document' : 'New document'"
          title="Cmd/Ctrl+Enter saves" @keydown="handleEditorKeydown" />

        <p class="text-xs text-dimmed">
          Shell syntax, as in the query bar: ObjectId('…'), ISODate('…'). Known fields autocomplete.
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton label="Save" :loading="saving" :disabled="!canSave" @click="save" />
      </div>
    </template>
  </UModal>
</template>
