<script setup lang="ts">
import type { PipelineStage } from "~/utils/aggregation";
import type { SavedAggregationStage, SavedQuery } from "~/utils/saved-query";

const props = defineProps<{
  /** The pipeline being authored, as the save button would store it. */
  stages: PipelineStage[];
}>();

const emit = defineEmits<{
  /** A saved pipeline was picked; the editor should load it. */
  apply: [stages: SavedAggregationStage[]];
}>();

const { db, collection } = useCollectionContext();

const { aggregations, saveAggregation, remove, clone } = useSavedQueries(
  () => db.value,
  () => collection.value,
);

/** A stage without an operator is an empty draft, so it is left out. */
const savableStages = computed<SavedAggregationStage[]>(() =>
  props.stages.flatMap((stage) =>
    stage.operator === undefined
      ? []
      : [{ operator: stage.operator, text: stage.text, enabled: stage.enabled }],
  ),
);

const toast = useToast();

function save(name: string) {
  if (savableStages.value.length === 0) return;

  const saved = saveAggregation(name, savableStages.value);

  toast.add({
    title: `Saved "${saved.name}"`,
    description: "Find it under My queries.",
    icon: "i-lucide-star",
    color: "success",
  });
}

function apply(entry: SavedQuery) {
  if (entry.kind !== "aggregate") return;

  emit("apply", entry.stages);
}
</script>

<template>
  <div class="flex items-start gap-2">
    <SaveQueryPopover label="Save this pipeline under a name" submit-label="Save pipeline"
      placeholder="Name this pipeline" :disabled="savableStages.length === 0" @save="save" />

    <SavedQueryList :entries="aggregations" icon="i-lucide-workflow" label="Saved pipelines of this collection"
      :heading="`Saved pipelines — ${collection}`"
      empty-message="No saved pipelines yet. Build a pipeline and press the star to keep it here." @run="apply"
      @clone="clone" @remove="remove" />
  </div>
</template>
