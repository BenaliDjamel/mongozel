<script setup lang="ts">
import {
  AGGREGATION_SAMPLE_SIZE,
  AGGREGATION_STAGE_OPERATORS,
} from "#shared/utils/aggregation-stages";
import type { StagePreviewPlan } from "~/utils/aggregation";

// One pipeline stage: operator picker and value editor on the left, the
// documents this stage outputs (or why there are none) on the right.
const props = defineProps<{
  /** 1-based position in the pipeline, shown as "Stage N". */
  stageNumber: number;
  /** Stage operator ("$match"); undefined until the user picks one. */
  operator?: string;
  /** What this stage's preview should do; undefined while the parent plans. */
  plan?: StagePreviewPlan;
  /** Field paths of the collection, for the value editor's autocomplete. */
  fieldPaths: string[];
}>();

const emit = defineEmits<{
  /** undefined clears the stage back to a draft. */
  "update:operator": [operator: string | undefined];
  "add-before": [];
  "add-after": [];
  remove: [];
}>();

/** Shell-syntax text of the operator's value. */
const text = defineModel<string>("text", { required: true });

/** Switched-off stages stay editable but leave the pipeline. */
const enabled = defineModel<boolean>("enabled", { required: true });

const collapsed = defineModel<boolean>("collapsed", { required: true });

const OPERATOR_NAMES = AGGREGATION_STAGE_OPERATORS.map(
  (operator) => operator.name,
);

// The parent intercepts operator changes to swap in the operator's template,
// so this is a prop + emit rather than a model.
const selectedOperator = computed({
  get: () => props.operator,
  set: (operator) => emit("update:operator", operator),
});

const invalid = computed(() => stageValueStatus(text.value) === "invalid");

const operatorDescription = computed(() =>
  stageOperatorDescription(props.operator),
);

/** The collapse button's target, so aria-controls can point at the body. */
const bodyId = useId();

function toggleCollapsed() {
  collapsed.value = !collapsed.value;
}

const rootSection = useTemplateRef<HTMLElement>("rootSection");

/** The pipeline summary's chips jump here: focusing also scrolls the card
 * into view, and screen readers announce the stage they landed on. */
function focusCard() {
  rootSection.value?.focus();
}

defineExpose({ focusCard });

const documentsApi = useDocumentsApi();

/** Ready-to-send request when the plan runs; undefined means no fetch. */
const previewRequest = computed(() => {
  const plan = props.plan;

  if (plan?.kind !== "run") return undefined;

  return documentsApi.aggregatePreviewBody(
    plan.requestStages,
    AGGREGATION_SAMPLE_SIZE,
  );
});

const { documents, status, errorMessage } = useAggregationPreview(
  () => previewRequest.value,
  { debounceMs: STAGE_PREVIEW_DEBOUNCE_MS },
);

/** Why the preview pane has nothing to fetch, for every non-"run" plan. */
const previewHint = computed<string | undefined>(() => {
  switch (props.plan?.kind) {
    case "excluded":
      return "Switched off — the pipeline skips this stage.";
    case "draft":
      return props.plan.missing === "operator"
        ? "Select an operator to build this stage."
        : "Add a value to see this stage's output.";
    case "invalid":
      return "Stage value is invalid — no preview";
    case "blocked":
      return props.plan.blockedBy.reason === "invalid"
        ? `Fix stage ${props.plan.blockedBy.stageNumber} to preview this stage.`
        : `Stage ${props.plan.blockedBy.stageNumber} writes to a collection, so stages after it never run in previews.`;
    case "write-stage":
      return `${props.operator} writes to a collection, so previews never execute it.`;
    default:
      return undefined;
  }
});

const menuItems = computed(() => [
  {
    label: "Add stage before",
    icon: "i-lucide-arrow-up",
    onSelect: () => emit("add-before"),
  },
  {
    label: "Add stage after",
    icon: "i-lucide-arrow-down",
    onSelect: () => emit("add-after"),
  },
  { type: "separator" as const },
  {
    label: "Delete stage",
    icon: "i-lucide-trash-2",
    color: "error" as const,
    onSelect: () => emit("remove"),
  },
]);
</script>

<template>
  <section ref="rootSection" :aria-label="`Stage ${stageNumber}`" tabindex="-1"
    class="rounded-lg border border-default bg-elevated/60 focus:outline-none">
    <header class="flex items-center gap-2 px-3 py-2">
      <UButton :icon="collapsed ? 'i-lucide-chevron-right' : 'i-lucide-chevron-down'" size="xs" color="neutral"
        variant="ghost" :aria-expanded="!collapsed" :aria-controls="bodyId"
        :aria-label="collapsed ? `Expand stage ${stageNumber}` : `Collapse stage ${stageNumber}`"
        @click="toggleCollapsed" />

      <span class="text-sm font-medium text-highlighted">Stage {{ stageNumber }}</span>

      <USelectMenu v-model="selectedOperator" :items="OPERATOR_NAMES" placeholder="Select operator" size="sm"
        :search-input="{ placeholder: 'Search operators' }" :aria-label="`Stage ${stageNumber} operator`"
        :title="operatorDescription" class="w-44 font-mono" />

      <!-- The banner below hides with a collapsed body; this signal stays. -->
      <span v-if="invalid" :title="`Stage ${stageNumber} value is invalid`">
        <UIcon name="i-lucide-triangle-alert" class="size-4 text-error" aria-hidden="true" />
        <span class="sr-only">Stage value is invalid</span>
      </span>

      <span class="flex-1" />

      <USwitch v-model="enabled" size="sm" :aria-label="`Include stage ${stageNumber} in the pipeline`"
        :title="enabled ? 'Stage runs in the pipeline' : 'Stage is switched off'" />

      <UDropdownMenu :items="menuItems">
        <UButton icon="i-lucide-ellipsis" size="xs" color="neutral" variant="ghost"
          :aria-label="`Stage ${stageNumber} actions`" />
      </UDropdownMenu>
    </header>

    <div v-show="!collapsed" :id="bodyId"
      :class="['grid gap-4 border-t border-default p-4 lg:grid-cols-2', !enabled && 'opacity-60']">
      <div class="space-y-2">
        <ShellObjectEditor v-model="text" :field-paths="fieldPaths" :invalid="invalid" :max-height-px="288"
          :ariaLabel="`Stage ${stageNumber} value`" placeholder="{ }"
          title="The stage operator's value, in shell syntax" />

        <p v-if="invalid" role="status" class="flex items-center gap-1.5 text-sm text-error">
          <UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" aria-hidden="true" />
          Stage value is invalid.
        </p>
        <p v-else-if="operatorDescription" class="text-xs text-dimmed">
          {{ operator }} — {{ operatorDescription }}
        </p>
      </div>

      <div class="min-w-0 space-y-2">
        <p class="text-xs font-medium text-muted">
          Output<template v-if="operator"> after {{ operator }}</template>
          <template v-if="plan?.kind === 'run' && status === 'success'">
            — sample of {{ formatCount(documents.length, "document") }}
          </template>
        </p>

        <AggregationPreviewDocuments v-if="plan?.kind === 'run'" :documents="documents" :status="status"
          :error-message="errorMessage" :ariaLabel="`Stage ${stageNumber} output documents`" />

        <p v-else-if="previewHint"
          class="flex min-h-32 items-center justify-center rounded-md border border-dashed border-default px-4 text-center text-sm text-muted">
          {{ previewHint }}
        </p>
      </div>
    </div>
  </section>
</template>
