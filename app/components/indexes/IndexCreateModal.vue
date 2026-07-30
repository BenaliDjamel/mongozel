<script setup lang="ts">
import type { CreateIndexRequest } from "#shared/api/types";
import { INDEX_FIELD_TYPES, type IndexFieldType } from "#shared/utils/index-spec";

const open = defineModel<boolean>("open", { required: true });

const emit = defineEmits<{
  /** The index was created; the index list is stale. */
  created: [];
}>();

const toast = useToast();

/** Collection name, shown in the dialog copy. */
const { collection } = useCollectionContext();

const TYPE_LABELS: Record<IndexFieldType, string> = {
  "1": "1 (ascending)",
  "-1": "-1 (descending)",
  text: "text",
  "2dsphere": "2dsphere",
  hashed: "hashed",
};

const typeItems = INDEX_FIELD_TYPES.map((type) => ({
  label: TYPE_LABELS[type],
  value: type,
}));

interface KeyFieldRow {
  /** Stable v-for key — rows are removable while their fields are edited. */
  id: number;
  field: string;
  type: IndexFieldType;
}

let rowSequence = 0;

function createRow(): KeyFieldRow {
  rowSequence += 1;

  return { id: rowSequence, field: "", type: "1" };
}

const keyRows = ref<KeyFieldRow[]>([createRow()]);

const customName = ref("");
const unique = ref(false);
const sparse = ref(false);
const ttlSeconds = ref<number | null>(null);
const partialFilterText = ref("");

// Every opening starts fresh: one blank ascending field, no options.
watch(open, (isOpen) => {
  if (!isOpen) return;

  keyRows.value = [createRow()];
  customName.value = "";
  unique.value = false;
  sparse.value = false;
  ttlSeconds.value = null;
  partialFilterText.value = "";
  createError.value = undefined;
});

function addRow() {
  keyRows.value.push(createRow());
}

function removeRow(id: number) {
  if (keyRows.value.length === 1) return;

  keyRows.value = keyRows.value.filter((row) => row.id !== id);
}

const trimmedFields = computed(() => keyRows.value.map((row) => row.field.trim()));

/** First field name used twice, shown as the inline complaint. */
const duplicatedField = computed(() => {
  const seen = new Set<string>();

  for (const field of trimmedFields.value) {
    if (!field) continue;

    if (seen.has(field)) return field;

    seen.add(field);
  }

  return undefined;
});

// The partial filter shares the query bar's grammar, so its normalizer
// doubles as the validator; empty means "no partial filter".
const normalizedPartialFilter = computed(() =>
  normalizeQueryFilter(partialFilterText.value),
);
const partialFilterValid = computed(
  () => normalizedPartialFilter.value !== undefined,
);

const canCreate = computed(
  () =>
    trimmedFields.value.every(Boolean) &&
    duplicatedField.value === undefined &&
    partialFilterValid.value,
);

const documentsApi = useDocumentsApi();

// Failures — invalid keys, name collisions, ... — fill createError and are
// shown in place; the modal stays open.
const {
  pending: creating,
  errorMessage: createError,
  run: runCreate,
} = useApiMutation(
  (index: Omit<CreateIndexRequest, "uri" | "db" | "collection">) =>
    documentsApi.createIndex(index),
  {
    onSuccess: ({ name }) => {
      open.value = false;
      emit("created");
      toast.add({
        title: "Index created",
        description: name,
        icon: "i-lucide-key-round",
        color: "success",
      });
    },
  },
);

function create() {
  if (!canCreate.value) return;

  runCreate({
    fields: keyRows.value.map((row) => ({ field: row.field.trim(), type: row.type })),
    name: customName.value.trim() || undefined,
    unique: unique.value,
    sparse: sparse.value,
    expireAfterSeconds: ttlSeconds.value ?? undefined,
    partialFilter: normalizedPartialFilter.value || undefined,
  });
}

function close() {
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Create index"
    :description="`Builds an index on ${collection}. Building over a large collection can take a while.`">
    <template #body>
      <div class="space-y-5">
        <UAlert v-if="createError" color="error" variant="subtle" icon="i-lucide-file-x"
          title="Could not create the index" :description="createError" />

        <fieldset>
          <legend class="text-sm font-medium text-highlighted">Fields</legend>

          <p class="mt-1 text-xs text-muted">
            In a compound index the field order is the sort order — list the most selective field first.
          </p>

          <ul class="mt-2 space-y-2">
            <li v-for="(row, rowIndex) in keyRows" :key="row.id" class="flex items-center gap-2">
              <UInput v-model="row.field" placeholder="field.path" autocomplete="off" class="flex-1 font-mono"
                :aria-label="`Field ${rowIndex + 1} name`" />
              <USelect v-model="row.type" :items="typeItems" class="w-44" :aria-label="`Field ${rowIndex + 1} type`" />
              <UButton icon="i-lucide-x" size="xs" color="neutral" variant="ghost"
                :disabled="keyRows.length === 1" :aria-label="`Remove field ${rowIndex + 1}`"
                @click="removeRow(row.id)" />
            </li>
          </ul>

          <p v-if="duplicatedField" class="mt-2 text-xs text-error" role="alert">
            {{ duplicatedField }} appears more than once.
          </p>

          <UButton icon="i-lucide-plus" label="Add field" size="xs" color="neutral" variant="subtle" class="mt-2"
            @click="addRow" />
        </fieldset>

        <fieldset>
          <legend class="text-sm font-medium text-highlighted">Options</legend>

          <div class="mt-2 space-y-4">
            <USwitch v-model="unique" label="Unique"
              description="Reject writes that duplicate an indexed value." />

            <USwitch v-model="sparse" label="Sparse"
              description="Skip documents that lack the indexed fields." />

            <UFormField label="Expire after (seconds)"
              help="TTL: documents are deleted this long after the indexed date. Leave empty for none.">
              <UInputNumber v-model="ttlSeconds" :min="0" placeholder="No expiry" aria-label="Expire after seconds" />
            </UFormField>

            <UFormField label="Name" help="Left empty, the server derives one from the fields.">
              <UInput v-model="customName" placeholder="field_1_other_-1" autocomplete="off" class="font-mono" />
            </UFormField>

            <UFormField label="Partial filter" :error="partialFilterValid ? undefined : 'Not a valid filter.'"
              help="Only documents matching this filter are indexed. Shell syntax, as in the query bar.">
              <ShellObjectEditor v-model="partialFilterText" :field-paths="[]" :invalid="!partialFilterValid"
                :max-height-px="160" ariaLabel="Partial filter" placeholder="{ rating: { $gt: 5 } }"
                @submit="create" />
            </UFormField>
          </div>
        </fieldset>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="subtle" label="Cancel" @click="close" />
        <UButton label="Create index" :loading="creating" :disabled="!canCreate" @click="create" />
      </div>
    </template>
  </UModal>
</template>
