<script setup lang="ts">
import type { PipelineStage } from "~/utils/aggregation";

// Compass-style chip row summarizing the pipeline: stage order and count at
// a glance, one chip per stage in pipeline order. Chips jump to their card.
const props = defineProps<{
  stages: PipelineStage[];
}>();

const emit = defineEmits<{
  /** A chip was activated: bring that stage's card into view. */
  select: [index: number];
}>();

type ChipStatus = "ready" | "draft" | "invalid" | "excluded";

const CHIP_COLOR: Record<ChipStatus, "primary" | "error" | "neutral"> = {
  ready: "primary",
  invalid: "error",
  draft: "neutral",
  excluded: "neutral",
};

const CHIP_NOTE: Record<ChipStatus, string> = {
  ready: "",
  draft: " — no operator yet",
  invalid: " — value is invalid",
  excluded: " — switched off",
};

interface PipelineChip {
  /** Operator name, or a placeholder while the stage is a draft. */
  label: string;
  status: ChipStatus;
  /** Tooltip: position plus what state the stage is in. */
  title: string;
  ariaLabel: string;
}

function chipStatus(stage: PipelineStage): ChipStatus {
  if (!stage.enabled) return "excluded";
  if (stage.operator === undefined) return "draft";
  if (stageValueStatus(stage.text) === "invalid") return "invalid";

  return "ready";
}

const chips = computed<PipelineChip[]>(() =>
  props.stages.map((stage, index) => {
    const status = chipStatus(stage);
    const operatorSuffix = stage.operator ? ` (${stage.operator})` : "";

    return {
      label: stage.operator ?? "…",
      status,
      title: `Stage ${index + 1}${CHIP_NOTE[status]}`,
      ariaLabel: `Go to stage ${index + 1}${operatorSuffix}${CHIP_NOTE[status]}`,
    };
  }),
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <ol aria-label="Pipeline overview" class="flex flex-wrap items-center gap-1.5">
      <li v-for="(chip, index) in chips" :key="index" class="flex items-center gap-1.5">
        <UIcon v-if="index > 0" name="i-lucide-chevron-right" class="size-3.5 shrink-0 text-dimmed"
          aria-hidden="true" />
        <UButton type="button" size="xs" :color="CHIP_COLOR[chip.status]" variant="subtle"
          class="rounded-full font-mono" :title="chip.title" :aria-label="chip.ariaLabel"
          @click="emit('select', index)">
          <span :class="chip.status === 'excluded' && 'line-through'">{{ chip.label }}</span>
        </UButton>
      </li>
    </ol>

    <span class="text-xs text-muted">
      {{ stages.length }} {{ stages.length === 1 ? "stage" : "stages" }}
    </span>
  </div>
</template>
