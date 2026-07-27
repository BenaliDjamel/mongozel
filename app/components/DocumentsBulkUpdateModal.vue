<script setup lang="ts">
import type { UpdateManyRequest } from "#shared/types/database";
import type { FetchErrorLike } from "~/utils/fetch-error";
import type { QueryField } from "~/utils/query-shortcuts";

const props = defineProps<{
  /** Active shell-syntax filter; "" targets every document. */
  filter: string;
  /** How many documents the filter currently matches. */
  matchedTotal: number;
  /** Known fields of the collection; autocomplete inside the operators. */
  fields: QueryField[];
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

/** Matches the todo's shape: operators ready, caret goes inside $set. */
const UPDATE_SEED = "{\n  $set: {\n    \n  },\n}";

const updateText = ref("");
const updateError = ref<string>();
const updating = ref(false);

watch(open, (isOpen) => {
  if (!isOpen) return;

  updateText.value = UPDATE_SEED;
  updateError.value = undefined;
});

const fieldPaths = computed(() => props.fields.map((field) => field.path));

const normalizedUpdate = computed(() => normalizeQueryFilter(updateText.value));
const canUpdate = computed(() => !!normalizedUpdate.value);

async function updateMatching() {
  const update = normalizedUpdate.value;

  if (!update || updating.value) return;

  updating.value = true;
  updateError.value = undefined;

  try {
    const { matchedCount, modifiedCount } = await $fetch(
      "/api/documents/update-many",
      {
        method: "POST",
        body: {
          uri: props.uri,
          db: props.db,
          collection: props.collection,
          filter: props.filter || undefined,
          update,
        } satisfies UpdateManyRequest,
      },
    );

    open.value = false;
    emit("changed");
    toast.add({
      title: `Updated ${formatNumber(modifiedCount)} of ${formatNumber(matchedCount)} matched`,
      icon: "i-lucide-check",
      color: "success",
    });
  } catch (error) {
    // Missing operators, bad field paths, connection loss — shown in place.
    updateError.value = fetchErrorMessage(error as FetchErrorLike);
  } finally {
    updating.value = false;
  }
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Update matching documents"
    :description="`Applies the update to every document the current filter matches in ${collection}.`">
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="updateError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not update the documents" :description="updateError" />

        <UAlert color="warning" variant="subtle" icon="i-lucide-layers"
          :title="`Will update ${formatNumber(matchedTotal)} ${matchedTotal === 1 ? 'document' : 'documents'}`"
          :description="filter ? undefined : `No filter is active — this touches all of ${collection}.`" />

        <p v-if="filter" class="rounded-md border border-default bg-elevated/40 p-2 font-mono text-xs text-muted">
          {{ filter }}
        </p>

        <ShellObjectEditor v-model="updateText" :field-paths="fieldPaths" :invalid="!canUpdate"
          :max-height-px="320" ariaLabel="Update document" title="Atomic operators: $set, $unset, $inc, …" />

        <p class="text-xs text-dimmed">
          Atomic operators only — { $set: { field: value } }, $unset, $inc, $rename, …
        </p>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton :label="`Update ${formatNumber(matchedTotal)} ${matchedTotal === 1 ? 'document' : 'documents'}`"
          :loading="updating" :disabled="!canUpdate" @click="updateMatching" />
      </div>
    </template>
  </UModal>
</template>
