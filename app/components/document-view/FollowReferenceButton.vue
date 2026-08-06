<script setup lang="ts">
// Deliberately featherweight: a document page renders one of these per
// ObjectId value, so the lookup, picker and navigation live in the panel's
// follow-reference controller — this is only the trigger.
const { objectId, fieldName } = defineProps<{
  /** Hex text of the ObjectId to follow. */
  objectId: string;
  /** Field holding the id, for the accessible label; array elements omit it. */
  fieldName?: string;
}>();

const followReference = useFollowReference();

const pending = computed(
  () => followReference?.pendingObjectId.value === objectId,
);

const label = computed(() =>
  fieldName
    ? `Follow ${fieldName} to the document it references`
    : "Follow this id to the document it references",
);
</script>

<template>
  <!-- Inline like the long-value toggle, so it flows right after the id. -->
  <button v-if="followReference" type="button" :disabled="pending" :aria-label="label"
    title="Go to the document this id references"
    class="ms-1.5 inline-flex h-4 items-center rounded-sm bg-elevated px-1.5 align-text-bottom text-dimmed transition-colors enabled:cursor-pointer hover:enabled:bg-accented hover:enabled:text-highlighted"
    @click="followReference.follow(objectId)">
    <UIcon :name="pending ? 'i-lucide-loader-circle' : 'i-lucide-arrow-up-right'" :class="pending && 'animate-spin'"
      class="size-3" aria-hidden="true" />
  </button>
</template>
