import type { AggregationStageInput } from "#shared/types/database";
import {
  AGGREGATION_STAGE_OPERATORS,
  isWriteStageOperator,
} from "#shared/utils/aggregation-stages";
import { parseShellValueText } from "#shared/utils/shell-value-text";

/** One stage of the pipeline being authored. */
export interface PipelineStage {
  /** Stable list identity across inserts and deletes — not the position. */
  id: number;
  /** Stage operator ("$match"); undefined until the user picks one. */
  operator?: string;
  /** Shell-syntax text of the operator's value. */
  text: string;
  /** Switched-off stages stay editable but leave the pipeline. */
  enabled: boolean;
  collapsed: boolean;
}

/**
 * Stage factory scoped to one pipeline editor. Module state would be shared
 * across editor instances — and across requests during server rendering —
 * so each editor owns its own id sequence instead.
 */
export function createPipelineStageFactory(): () => PipelineStage {
  let nextStageId = 0;

  return () => {
    nextStageId += 1;

    return {
      id: nextStageId,
      operator: undefined,
      text: "",
      enabled: true,
      collapsed: false,
    };
  };
}

export type StageValueStatus = "empty" | "invalid" | "valid";

/** Whether the stage value text parses: syntax errors and unevaluable text
 * (an unfilled `collection` placeholder) both flag the stage. */
export function stageValueStatus(text: string): StageValueStatus {
  const parsed = parseShellValueText(text);

  if (parsed.outcome === "empty") return "empty";

  return parsed.outcome === "value" ? "valid" : "invalid";
}

const TEMPLATE_BY_OPERATOR = new Map(
  AGGREGATION_STAGE_OPERATORS.map((operator) => [
    operator.name,
    operator.template,
  ]),
);

const DESCRIPTION_BY_OPERATOR = new Map(
  AGGREGATION_STAGE_OPERATORS.map((operator) => [
    operator.name,
    operator.description,
  ]),
);

export function stageOperatorDescription(
  operatorName: string | undefined,
): string | undefined {
  return operatorName === undefined
    ? undefined
    : DESCRIPTION_BY_OPERATOR.get(operatorName);
}

/**
 * The editor text after switching a stage to another operator: an untouched
 * stage (empty, or still holding the previous operator's template) receives
 * the new operator's template — or clears back to a blank draft when the
 * operator is cleared. Edited text is the user's and is kept either way.
 */
export function stageTextForOperator(
  currentText: string,
  previousOperator: string | undefined,
  nextOperator: string | undefined,
): string {
  const previousTemplate =
    previousOperator === undefined
      ? undefined
      : TEMPLATE_BY_OPERATOR.get(previousOperator);

  const untouched = !currentText.trim() || currentText === previousTemplate;

  if (!untouched) return currentText;

  if (nextOperator === undefined) return "";

  return TEMPLATE_BY_OPERATOR.get(nextOperator) ?? currentText;
}

/** Why the pipeline stops before a stage. */
export interface PreviewBlocker {
  /** "invalid" is fixable in place; a "write-stage" can only move or go. */
  reason: "invalid" | "write-stage";
  /** 1-based number of the blocking stage, for display. */
  stageNumber: number;
}

/**
 * What the preview pane of one stage should do. Only "run" fetches; every
 * other kind renders a hint explaining why there is nothing to fetch.
 */
export type StagePreviewPlan =
  | { kind: "run"; requestStages: AggregationStageInput[] }
  /** Not part of the pipeline yet — the operator or the value is missing. */
  | { kind: "draft"; missing: "operator" | "value" }
  /** Switched off, so the pipeline skips it. */
  | { kind: "excluded" }
  /** Its own value does not parse. */
  | { kind: "invalid" }
  /** An earlier stage stops the pipeline, so this one cannot run truthfully. */
  | { kind: "blocked"; blockedBy: PreviewBlocker }
  /** $out / $merge — previews never execute writes. */
  | { kind: "write-stage" };

/**
 * Plans every stage's preview in pipeline order. Drafts and switched-off
 * stages are skipped without consequence; an invalid or write stage blocks
 * everything after it, because running the remainder without the stage the
 * user is still writing would preview a pipeline they did not ask for.
 */
export function planStagePreviews(stages: PipelineStage[]): StagePreviewPlan[] {
  const plans: StagePreviewPlan[] = [];
  const runnablePrefix: AggregationStageInput[] = [];
  let blockedBy: PreviewBlocker | undefined;

  for (const [index, stage] of stages.entries()) {
    if (!stage.enabled) {
      plans.push({ kind: "excluded" });
      continue;
    }

    if (stage.operator === undefined) {
      plans.push({ kind: "draft", missing: "operator" });
      continue;
    }

    const valueStatus = stageValueStatus(stage.text);

    if (valueStatus === "empty") {
      plans.push({ kind: "draft", missing: "value" });
      continue;
    }

    if (valueStatus === "invalid") {
      plans.push({ kind: "invalid" });
      blockedBy ??= { reason: "invalid", stageNumber: index + 1 };
      continue;
    }

    if (isWriteStageOperator(stage.operator)) {
      plans.push({ kind: "write-stage" });
      blockedBy ??= { reason: "write-stage", stageNumber: index + 1 };
      continue;
    }

    if (blockedBy !== undefined) {
      plans.push({ kind: "blocked", blockedBy });
      continue;
    }

    runnablePrefix.push({ operator: stage.operator, text: stage.text });
    plans.push({ kind: "run", requestStages: [...runnablePrefix] });
  }

  return plans;
}
