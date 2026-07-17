<script setup lang="ts">
import type { FetchErrorLike } from "~/utils/fetch-error";

const props = defineProps<{
  /** Source document in relaxed EJSON form; the editor opens on its clone. */
  document?: Record<string, unknown>;
  uri: string;
  db: string;
  collection: string;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** The clone was inserted; the document list is stale. */
  saved: [];
}>();

const toast = useToast();

const text = ref("");
const saveError = ref<string>();
const saving = ref(false);

const editor = useTemplateRef("editor");

// Every opening starts a fresh clone of the source document shown then.
watch(open, async (isOpen) => {
  if (!isOpen || !props.document) return;

  text.value = cloneDocumentText(props.document);
  saveError.value = undefined;

  await nextTick();
  editor.value?.textareaRef?.focus();
});

// The clone is an object literal in the query bar's grammar, so its
// normalizer doubles as the validator; "" (empty input) is not a document.
const normalizedDocument = computed(() => normalizeQueryFilter(text.value));
const canSave = computed(() => !!normalizedDocument.value);

async function save() {
  if (!canSave.value || saving.value) return;

  saving.value = true;
  saveError.value = undefined;

  try {
    const { insertedId } = await $fetch("/api/documents/insert", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        document: normalizedDocument.value,
      },
    });

    open.value = false;
    emit("saved");
    toast.add({
      title: "Document cloned",
      description: `_id: ${insertedId}`,
      icon: "i-lucide-copy-plus",
      color: "success",
    });
  } catch (error) {
    // Parse errors, duplicate ids, ... — shown in place, the modal stays.
    saveError.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    saving.value = false;
  }
}

function handleEditorKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    save();
  }
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Clone document"
    description="Adjust the copy before saving. A fresh _id was generated — keep it, or set your own.">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="saveError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not save the document" :description="saveError" />

        <QueryEditor ref="editor" v-model="text" :invalid="!canSave" :aria-invalid="!canSave" :max-height-px="400"
          aria-label="Cloned document" title="Cmd/Ctrl+Enter saves" @keydown="handleEditorKeydown" />

        <p class="text-xs text-dimmed">
          Shell syntax, as in the query bar: ObjectId('…'), ISODate('…').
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
