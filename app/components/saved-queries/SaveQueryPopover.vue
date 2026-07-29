<script setup lang="ts">
// The star button shared by the query bar and the pipeline editor: it only
// collects a name, the parent decides what gets saved under it.
defineProps<{
  /** Accessible name and tooltip of the trigger. */
  label: string;
  submitLabel: string;
  /** Placeholder and accessible name of the name field. */
  placeholder: string;
  /** Nothing worth saving yet — an empty or invalid query, or no stages. */
  disabled?: boolean;
}>();

const emit = defineEmits<{
  save: [name: string];
}>();

const open = ref(false);
const draftName = ref("");

watch(open, (isOpen) => {
  if (isOpen) draftName.value = "";
});

function submit() {
  const name = draftName.value.trim();

  if (!name) return;

  emit("save", name);
  open.value = false;
}
</script>

<template>
  <UPopover v-model:open="open">
    <UButton type="button" icon="i-lucide-star" color="neutral" variant="subtle" :aria-label="label" :title="label"
      :disabled="disabled" />

    <template #content>
      <form class="w-64 space-y-2 p-3" @submit.prevent="submit">
        <UInput v-model="draftName" :placeholder="placeholder" :aria-label="placeholder" autofocus class="w-full" />
        <UButton type="submit" :label="submitLabel" block :disabled="!draftName.trim()" />
      </form>
    </template>
  </UPopover>
</template>
