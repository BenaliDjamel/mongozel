<script setup lang="ts">
import type { DeleteManyRequest } from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";

const props = defineProps<{
  /** Active shell-syntax filter; "" targets every document. */
  filter: string;
  /** How many documents the filter currently matches. */
  matchedTotal: number;
  uri: string;
  db: string;
  collection: string;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** Documents changed; the list is stale. */
  changed: [];
}>();

const toast = useToast();

const deleteError = ref<string>();
const deleting = ref(false);

watch(open, (isOpen) => {
  if (isOpen) deleteError.value = undefined;
});

async function deleteMatching() {
  if (deleting.value) return;

  deleting.value = true;
  deleteError.value = undefined;

  try {
    const { deletedCount } = await $fetch("/api/documents/delete-many", {
      method: "POST",
      body: {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        filter: props.filter || undefined,
      } satisfies DeleteManyRequest,
    });

    open.value = false;
    emit("changed");
    toast.add({
      title: `Deleted ${formatNumber(deletedCount)} ${deletedCount === 1 ? "document" : "documents"}`,
      icon: "i-lucide-trash-2",
      color: "warning",
    });
  } catch (error) {
    // Connection loss, permissions, ... — shown in place, the modal stays.
    deleteError.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    deleting.value = false;
  }
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Delete matching documents"
    :description="`Deletes every document the current filter matches in ${collection}. There is no undo.`">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="deleteError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not delete the documents" :description="deleteError" />

        <UAlert color="error" variant="subtle" icon="i-lucide-triangle-alert"
          :title="`Will delete ${formatNumber(matchedTotal)} ${matchedTotal === 1 ? 'document' : 'documents'}`"
          :description="filter ? undefined : `No filter is active — this empties ${collection}.`" />

        <p v-if="filter" class="rounded-md border border-default bg-elevated/40 p-2 font-mono text-xs text-muted">
          {{ filter }}
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton color="error"
          :label="`Delete ${formatNumber(matchedTotal)} ${matchedTotal === 1 ? 'document' : 'documents'}`"
          :loading="deleting" @click="deleteMatching" />
      </div>
    </template>
  </UModal>
</template>
