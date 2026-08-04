<script setup lang="ts">
import type { AggregationPreviewStatus } from "~/composables/useAggregationPreview";

// Horizontally scrolling strip of sampled documents, as Compass previews
// them — used for the collection input and for each stage's output.
defineProps<{
  /** Sampled documents in relaxed EJSON form. */
  documents: Record<string, unknown>[];
  status: AggregationPreviewStatus;
  errorMessage?: string;
  /** Accessible name of the strip, e.g. "Stage 1 output documents". */
  ariaLabel: string;
}>();

/**
 * Index-prefixed identity: a preview may repeat the same _id ($unwind), and
 * a different document landing in a slot must remount its card so tree
 * expansion state never bleeds from the previous sample.
 */
function previewDocumentKey(
  document: Record<string, unknown>,
  index: number,
): string {
  return `${index}:${documentIdentityKey(document, index)}`;
}
</script>

<template>
  <UAlert v-if="status === 'error'" color="error" variant="subtle" icon="i-lucide-file-x"
    title="Could not run the pipeline" :description="errorMessage" />

  <div v-else-if="status === 'pending'" role="status" aria-label="Loading preview documents"
    class="flex gap-3 overflow-x-hidden">
    <USkeleton v-for="i in 3" :key="i" class="h-40 w-72 shrink-0 rounded-lg" />
  </div>

  <p v-else-if="status === 'success' && !documents.length"
    class="flex min-h-32 items-center justify-center text-sm text-muted">
    No preview documents
  </p>

  <ul v-else-if="status === 'success'" :aria-label="ariaLabel" class="flex gap-3 overflow-x-auto pb-1">
    <li v-for="(document, index) in documents" :key="previewDocumentKey(document, index)"
      class="max-h-56 w-72 shrink-0 overflow-auto rounded-lg border border-default bg-elevated">
      <DocumentJson :document="document" />
    </li>
  </ul>
</template>
