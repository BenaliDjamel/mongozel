<script setup lang="ts">
const props = defineProps<{
  /** Active shell-syntax filter; "" targets every document. */
  filter: string;
  /** How many documents the filter currently matches; null when the server
   * could not count them. */
  matchedTotal: number | null;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** Documents changed; the list is stale. */
  changed: [];
}>();

const toast = useToast();

const matchedCountText = computed(() =>
  props.matchedTotal === null
    ? "the matching documents"
    : formatCount(props.matchedTotal, "document"),
);

watch(open, (isOpen) => {
  if (isOpen) deleteError.value = undefined;
});

/** Collection name, shown in the dialog copy. */
const { collection } = useCollectionContext();

const documentsApi = useDocumentsApi();

// Failures — connection loss, permissions, ... — fill deleteError and are
// shown in place; the modal stays open.
const {
  pending: deleting,
  errorMessage: deleteError,
  run: deleteMatching,
} = useApiMutation(
  () => documentsApi.deleteMany(props.filter),
  {
    onSuccess: ({ deletedCount }) => {
      open.value = false;
      emit("changed");
      toast.add({
        title: `Deleted ${formatCount(deletedCount, "document")}`,
        icon: "i-lucide-trash-2",
        color: "warning",
      });
    },
  },
);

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
          :title="`Will delete ${matchedCountText}`"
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
          :label="`Delete ${matchedCountText}`"
          :loading="deleting" @click="deleteMatching" />
      </div>
    </template>
  </UModal>
</template>
