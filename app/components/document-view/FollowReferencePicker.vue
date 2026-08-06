<script setup lang="ts">
// The one picker a document panel mounts for all of its follow buttons:
// it shows when a followed id exists in several collections.
const followReference = useFollowReference();

const open = computed({
  get: () => followReference?.choice.value !== undefined,
  set: (isOpen) => {
    if (!isOpen && followReference) followReference.choice.value = undefined;
  },
});

const choice = computed(() => followReference?.choice.value);
</script>

<template>
  <UModal v-if="followReference" v-model:open="open" title="Followed id exists in several collections"
    :description="choice ? `Documents with _id ${choice.objectId} were found in ${choice.collections.length} collections. Open which one?` : undefined">
    <template #body>
      <ul v-if="choice" aria-label="Collections holding the followed id" class="space-y-1">
        <li v-for="name in choice.collections" :key="name">
          <UButton :label="name" icon="i-lucide-folder" color="neutral" variant="ghost" size="sm" block
            class="justify-start font-mono" @click="followReference.jumpTo(choice.objectId, name)" />
        </li>
      </ul>
    </template>
  </UModal>
</template>
