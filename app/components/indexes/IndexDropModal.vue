<script setup lang="ts">
import type { IndexInfo } from "#shared/api/types";

const props = defineProps<{
  /** Index about to be dropped. */
  index?: IndexInfo;
}>();

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** The index was dropped; the index list is stale. */
  dropped: [];
}>();

const toast = useToast();

/** Collection name, shown in the dialog copy. */
const { collection } = useCollectionContext();

// Dropping is irreversible and rebuilding over a large collection is
// expensive, so the name must be retyped — a heavier confirmation than the
// document modals' single click, on purpose.
const confirmationText = ref("");

const confirmed = computed(
  () => props.index !== undefined && confirmationText.value === props.index.name,
);

watch(open, (isOpen) => {
  if (!isOpen) return;

  confirmationText.value = "";
  dropError.value = undefined;
});

const documentsApi = useDocumentsApi();

const {
  pending: dropping,
  errorMessage: dropError,
  run: runDrop,
} = useApiMutation((name: string) => documentsApi.dropIndex(name), {
  onSuccess: (_result, name) => {
    open.value = false;
    emit("dropped");
    toast.add({
      title: "Index dropped",
      description: name,
      icon: "i-lucide-trash-2",
      color: "warning",
    });
  },
});

function confirmDrop() {
  if (!props.index || !confirmed.value) return;

  runDrop(props.index.name);
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Drop index"
    :description="`Removes the index from ${collection}. There is no undo — queries relying on it fall back to scans.`">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="dropError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not drop the index" :description="dropError" />

        <p class="text-sm text-muted">
          Type <span class="font-mono text-highlighted">{{ index?.name }}</span> to confirm.
        </p>

        <UInput v-model="confirmationText" :placeholder="index?.name" autocomplete="off" class="w-full font-mono"
          aria-label="Index name confirmation" @keydown.enter="confirmDrop" />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton color="error" label="Drop index" :loading="dropping" :disabled="!confirmed" @click="confirmDrop" />
      </div>
    </template>
  </UModal>
</template>
