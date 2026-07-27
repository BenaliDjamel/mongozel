<script setup lang="ts">
import type {
  DeleteDocumentRequest,
  InsertDocumentRequest,
} from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";

const props = defineProps<{
  /** Document about to be deleted, in relaxed EJSON form. */
  document?: Record<string, unknown>;
  uri: string;
  db: string;
  collection: string;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** The collection changed (delete or undo); the document list is stale. */
  changed: [];
}>();

const toast = useToast();

/** How long the undo action stays available after a delete. */
const UNDO_WINDOW_MS = 10_000;

const deleting = ref(false);
const deleteError = ref<string>();

const idDisplay = computed(() =>
  props.document ? displayEjsonValue(props.document._id) : undefined,
);

watch(open, (isOpen) => {
  if (isOpen) deleteError.value = undefined;
});

async function confirmDelete() {
  // Captured now: the undo closure must survive the modal moving on.
  const document = props.document;
  if (!document || deleting.value) return;

  deleting.value = true;
  deleteError.value = undefined;

  try {
    await $fetch("/api/documents/delete", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        id: document._id,
      } satisfies DeleteDocumentRequest,
    });

    open.value = false;
    emit("changed");
    toast.add({
      title: "Document deleted",
      description: idDisplay.value ? `_id: ${idDisplay.value.text}` : undefined,
      icon: "i-lucide-trash-2",
      color: "warning",
      duration: UNDO_WINDOW_MS,
      actions: [
        {
          label: "Undo",
          color: "neutral",
          variant: "outline",
          onClick: () => undoDelete(document),
        },
      ],
    });
  } catch (error) {
    // Not found (already gone), connection loss, ... — the modal stays.
    deleteError.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    deleting.value = false;
  }
}

/** Compensating insert: the document went out with its original _id, so
 * undo restores it exactly as the client last saw it. */
async function undoDelete(document: Record<string, unknown>) {
  try {
    await $fetch("/api/documents/insert", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        document: documentToShellText(document),
      } satisfies InsertDocumentRequest,
    });

    emit("changed");
    toast.add({
      title: "Document restored",
      icon: "i-lucide-undo-2",
      color: "success",
    });
  } catch (error) {
    toast.add({
      title: "Could not restore the document",
      description: fetchErrorMessage(error as FetchErrorLike),
      icon: "i-lucide-file-x",
      color: "error",
    });
  }
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Delete document"
    :description="`Deletes one document from ${collection}. You can undo for ${UNDO_WINDOW_MS / 1000} seconds after.`">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="deleteError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not delete the document" :description="deleteError" />

        <p v-if="idDisplay" class="font-mono text-sm">
          <span class="text-doc-key">_id : </span><span :class="idDisplay.colorClass">{{ idDisplay.text }}</span>
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton color="error" label="Delete" :loading="deleting" @click="confirmDelete" />
      </div>
    </template>
  </UModal>
</template>
