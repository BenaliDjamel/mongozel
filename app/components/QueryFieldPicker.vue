<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from "@nuxt/ui";
import type { QueryField, QueryFieldType } from "~/utils/query-shortcuts";

// A searchable dropdown of the collection's fields, typed by their sample
// values, so a query clause is one pick away instead of typed by hand.
const props = defineProps<{
  fields: QueryField[];
}>();

const emit = defineEmits<{
  select: [field: QueryField];
}>();

const FIELD_TYPE_ICONS: Record<QueryFieldType, string> = {
  ObjectId: "i-lucide-key-round",
  date: "i-lucide-calendar",
  UUID: "i-lucide-fingerprint",
  binary: "i-lucide-binary",
  string: "i-lucide-type",
  number: "i-lucide-hash",
  boolean: "i-lucide-toggle-left",
  null: "i-lucide-circle-slash",
  array: "i-lucide-brackets",
  object: "i-lucide-braces",
  unknown: "i-lucide-circle-help",
};

const isOpen = ref(false);

function pick(field: QueryField) {
  isOpen.value = false;
  emit("select", field);
}

const groups = computed<CommandPaletteGroup<CommandPaletteItem>[]>(() => [
  {
    id: "fields",
    items: props.fields.map((field) => {
      const type = queryFieldTypeOf(field.sample);

      return {
        label: field.path,
        suffix: type,
        icon: FIELD_TYPE_ICONS[type],
        onSelect: () => pick(field),
      };
    }),
  },
]);
</script>

<template>
  <UPopover v-model:open="isOpen">
    <UButton type="button" icon="i-lucide-list-plus" color="neutral" variant="subtle" aria-label="Insert a field"
      title="Insert a field into the query" :disabled="!fields.length" />

    <template #content>
      <UCommandPalette :groups="groups" placeholder="Search fields..." :close="false" class="max-h-80 w-72"
        :ui="{ item: 'cursor-pointer', itemLabelBase: 'font-mono text-xs' }" />
    </template>
  </UPopover>
</template>
