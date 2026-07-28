<script setup lang="ts">
import type { AggregatePreviewRequest } from "#shared/types/database";
import { AGGREGATION_SAMPLE_SIZE } from "#shared/utils/aggregation-stages";
import type { PipelineStage, StagePreviewPlan } from "~/utils/aggregation";

const props = defineProps<{
  uri: string;
  db: string;
  collection: string;
  /** Listed collection count; 0 when unknown (MongoDB views report none). */
  documentCount: number;
  /** Whether this panel is the visible view; a hidden panel stops fetching. */
  active: boolean;
}>();

const createPipelineStage = createPipelineStageFactory();

const stages = ref<PipelineStage[]>([createPipelineStage()]);

// Every collection starts with a fresh single-stage pipeline, the same way
// the documents view resets its query. The uri is part of the key: two
// clusters can share a db/collection name, and a pipeline drafted against
// one must not silently run against the other.
watch(
  () => [props.uri, props.db, props.collection],
  () => {
    stages.value = [createPipelineStage()];
  },
);

/** What each stage's preview pane should do, index-aligned with `stages`. */
const previewPlans = computed<StagePreviewPlan[]>(() =>
  planStagePreviews(stages.value),
);

/** Ready-to-send request per stage; undefined for every non-"run" plan. */
const previewRequests = computed<(AggregatePreviewRequest | undefined)[]>(() =>
  previewPlans.value.map((plan) =>
    plan.kind === "run"
      ? {
          uri: props.uri,
          db: props.db,
          collection: props.collection,
          stages: plan.requestStages,
          sampleSize: AGGREGATION_SAMPLE_SIZE,
        }
      : undefined,
  ),
);

// --- Collection input preview ----------------------------------------------

const inputPreviewRequest = computed<AggregatePreviewRequest | undefined>(() =>
  props.active
    ? {
        uri: props.uri,
        db: props.db,
        collection: props.collection,
        stages: [],
        sampleSize: AGGREGATION_SAMPLE_SIZE,
      }
    : undefined,
);

const {
  documents: inputDocuments,
  status: inputStatus,
  errorMessage: inputErrorMessage,
} = useAggregationPreview(() => inputPreviewRequest.value);

const inputPreviewOpen = ref(true);
const inputPreviewId = useId();

/** Autocomplete fields for the stage editors, from the sampled documents. */
const fieldPaths = computed(() =>
  queryFieldsFromSamples(collectDocumentsFieldSamples(inputDocuments.value)).map(
    (field) => field.path,
  ),
);

// --- Stage operations ------------------------------------------------------

const panelRoot = useTemplateRef<HTMLElement>("panelRoot");

function insertStageAt(index: number) {
  stages.value.splice(index, 0, createPipelineStage());
}

/** The "..." menu closes onto a removed trigger; the panel catches focus. */
function removeStageAt(index: number) {
  stages.value.splice(index, 1);
  panelRoot.value?.focus();
}

function setStageOperator(stage: PipelineStage, operator: string | undefined) {
  stage.text = stageTextForOperator(stage.text, stage.operator, operator);
  stage.operator = operator;
}

// Template refs land here by index, so summary chips can focus their card.
const stageCardComponents = ref<({ focusCard: () => void } | undefined)[]>([]);

onBeforeUpdate(() => {
  stageCardComponents.value = [];
});

function setStageCardRef(index: number, component: unknown) {
  stageCardComponents.value[index] =
    (component as { focusCard: () => void } | null) ?? undefined;
}

/** A summary chip was clicked: reveal the stage and land focus on it. */
async function jumpToStage(index: number) {
  const stage = stages.value[index];
  if (!stage) return;

  stage.collapsed = false;

  await nextTick();
  stageCardComponents.value[index]?.focusCard();
}
</script>

<template>
  <div ref="panelRoot" tabindex="-1" class="focus:outline-none">
    <AggregationPipelineSummary v-if="stages.length" :stages="stages" class="mb-4" @select="jumpToStage" />

    <section class="rounded-lg border border-default">
      <button type="button" :aria-expanded="inputPreviewOpen" :aria-controls="inputPreviewId"
        class="flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left"
        @click="inputPreviewOpen = !inputPreviewOpen">
        <UIcon :name="inputPreviewOpen ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
          class="size-4 shrink-0 text-dimmed" aria-hidden="true" />
        <span class="text-sm font-medium text-highlighted">
          <template v-if="documentCount > 0">
            {{ formatNumber(documentCount) }} {{ documentCount === 1 ? "document" : "documents" }} in the collection
          </template>
          <template v-else>Documents in the collection</template>
        </span>
      </button>

      <div v-show="inputPreviewOpen" :id="inputPreviewId" class="border-t border-default p-4">
        <AggregationPreviewDocuments :documents="inputDocuments" :status="inputStatus"
          :error-message="inputErrorMessage" ariaLabel="Collection input documents" />
      </div>
    </section>

    <ol v-if="stages.length" aria-label="Pipeline stages">
      <li v-for="(stage, index) in stages" :key="stage.id">
        <div class="flex justify-center py-1.5">
          <UButton icon="i-lucide-plus" size="xs" color="neutral" variant="subtle" class="rounded-full"
            :aria-label="`Add stage before stage ${index + 1}`" :title="`Add stage before stage ${index + 1}`"
            @click="insertStageAt(index)" />
        </div>

        <AggregationStageCard :ref="(component) => setStageCardRef(index, component)" v-model:text="stage.text"
          v-model:enabled="stage.enabled" v-model:collapsed="stage.collapsed" :stage-number="index + 1"
          :operator="stage.operator"
          :plan="previewPlans[index]" :preview-request="previewRequests[index]" :field-paths="fieldPaths"
          @update:operator="setStageOperator(stage, $event)" @add-before="insertStageAt(index)"
          @add-after="insertStageAt(index + 1)" @remove="removeStageAt(index)" />
      </li>
    </ol>

    <EmptyState v-else icon="i-lucide-workflow" title="This pipeline has no stages"
      description="Add a stage to start building the aggregation."
      class="mt-6 rounded-lg border border-dashed border-default px-6 py-12" />

    <div class="mt-4 flex justify-center">
      <UButton icon="i-lucide-plus" label="Add stage" @click="insertStageAt(stages.length)" />
    </div>

    <p class="mt-3 text-center">
      <a href="https://www.mongodb.com/docs/manual/core/aggregation-pipeline/" target="_blank" rel="noopener"
        class="text-sm text-primary hover:underline">
        Learn more about aggregation pipeline stages
      </a>
    </p>
  </div>
</template>
