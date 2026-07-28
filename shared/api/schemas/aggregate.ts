import { z } from "zod";
import {
  AGGREGATION_SAMPLE_SIZE,
  isKnownStageOperator,
  isWriteStageOperator,
} from "../../utils/aggregation-stages";
import { parseShellValueText } from "../../utils/shell-value-text";
import { collectionRequestSchema } from "./collection";

const SAMPLE_SIZE_MAX = 50;
const STAGE_COUNT_MAX = 100;

export const stageInputSchema = z.object({
  /** Stage operator name, e.g. "$match". */
  operator: z.string(),
  /** Shell-syntax text of the operator's value. */
  text: z.string(),
});

/**
 * The stage list validated and parsed into pipeline documents, all-or-nothing.
 * Parsing happens during validation — unfinished stages are the normal
 * authoring state, and a malformed pipeline never needs the cluster.
 */
const pipelineStagesSchema = z
  .array(stageInputSchema)
  .max(STAGE_COUNT_MAX, `A pipeline may have at most ${STAGE_COUNT_MAX} stages.`)
  .transform((stages, ctx) => {
    const pipeline: Record<string, unknown>[] = [];

    for (const [index, stage] of stages.entries()) {
      const label = `stage ${index + 1}`;

      if (!isKnownStageOperator(stage.operator)) {
        ctx.addIssue({
          code: "custom",
          message: `Unknown aggregation stage operator in ${label}.`,
        });

        return z.NEVER;
      }

      // Defense in depth: the client never sends write stages for previews.
      if (isWriteStageOperator(stage.operator)) {
        ctx.addIssue({
          code: "custom",
          message: `${stage.operator} writes to a collection and is not executed in previews.`,
        });

        return z.NEVER;
      }

      const text = stage.text.trim();

      if (!text) {
        ctx.addIssue({
          code: "custom",
          message: `Missing value for ${label} (${stage.operator}).`,
        });

        return z.NEVER;
      }

      const parsed = parseShellValueText(text);

      if (parsed.outcome !== "value") {
        ctx.addIssue({
          code: "custom",
          message:
            parsed.outcome === "syntax-error"
              ? `Invalid ${label} (${stage.operator}) value: ${parsed.message}`
              : `Invalid ${label} (${stage.operator}) value.`,
        });

        return z.NEVER;
      }

      pipeline.push({ [stage.operator]: parsed.value });
    }

    return pipeline;
  });

export const aggregatePreviewSchema = collectionRequestSchema.extend({
  stages: pipelineStagesSchema,
  /** A number is clamped to [1, max]; omitted means the shared default. */
  sampleSize: z
    .number()
    .optional()
    .transform((value) =>
      value === undefined || !Number.isFinite(value)
        ? AGGREGATION_SAMPLE_SIZE
        : Math.min(SAMPLE_SIZE_MAX, Math.max(1, Math.trunc(value))),
    ),
});
