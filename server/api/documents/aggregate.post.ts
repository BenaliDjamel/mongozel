import { EJSON } from "bson";
import type { Document } from "mongodb";
import type { AggregatePreviewResult } from "#shared/types/database";
import {
  AGGREGATION_SAMPLE_SIZE,
  isKnownStageOperator,
  isWriteStageOperator,
} from "#shared/utils/aggregation-stages";

const SAMPLE_SIZE_MAX = 50;
const STAGE_COUNT_MAX = 100;

// A preview must never hang the UI behind a runaway $group or $sort.
const PREVIEW_TIMEOUT_MS = 10_000;

// POST rather than GET: the connection string may carry credentials, which
// must not end up in URLs (access logs, browser history).
export default defineEventHandler(
  async (event): Promise<AggregatePreviewResult> => {
    const body = await readBody(event).catch(() => null);

    // Validate and parse before connecting: unfinished stages are the normal
    // authoring state (templates ship with unfilled placeholders), and a
    // malformed pipeline never needs the cluster.
    const { dbName, collectionName } = readCollectionTargetOrBadRequest(body);
    const stages = readPipelineStagesOrBadRequest(body);
    const sampleSize = readSampleSize(body);

    const client = await mongoClientFromBody(body);

    // The trailing $limit turns the pipeline into a sample: enough documents
    // to preview the stage's output without streaming the full result.
    const pipeline: Document[] = [...stages, { $limit: sampleSize }];

    const collection = client.db(dbName).collection(collectionName);

    // A gone client aborts the aggregation: when the browser cancels a
    // superseded preview, its run must not keep working the cluster. The
    // response's "close" is the abort signal — the request's fires when the
    // body finishes parsing, long before the aggregation runs — and after a
    // normal completion writableEnded is already true, so nothing aborts.
    const abort = new AbortController();

    event.node.res.once("close", () => {
      if (!event.node.res.writableEnded) abort.abort();
    });

    let documents: Document[];

    try {
      documents = await collection
        .aggregate(pipeline, {
          maxTimeMS: PREVIEW_TIMEOUT_MS,
          allowDiskUse: true,
          signal: abort.signal,
        })
        .toArray();
    } catch (error) {
      throw pipelineRunErrorToHttpError(error);
    }

    return {
      // Relaxed EJSON keeps BSON types distinguishable on the client
      // (ObjectId -> {$oid}, Date -> {$date}) while numbers stay plain.
      documents: documents.map(
        (document) =>
          EJSON.serialize(document, { relaxed: true }) as Record<
            string,
            unknown
          >,
      ),
    };
  },
);

/** A number is clamped to [1, max]; anything else means the shared default. */
function readSampleSize(body: unknown): number {
  const raw = (body as { sampleSize?: unknown } | null)?.sampleSize;

  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return AGGREGATION_SAMPLE_SIZE;
  }

  return Math.min(SAMPLE_SIZE_MAX, Math.max(1, Math.trunc(raw)));
}

/** The `stages` array parsed into pipeline documents, all-or-nothing. */
function readPipelineStagesOrBadRequest(body: unknown): Document[] {
  const raw = (body as { stages?: unknown } | null)?.stages;

  if (!Array.isArray(raw)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Body must include a `stages` array.",
    });
  }

  if (raw.length > STAGE_COUNT_MAX) {
    throw createError({
      statusCode: 400,
      statusMessage: `A pipeline may have at most ${STAGE_COUNT_MAX} stages.`,
    });
  }

  return raw.map((stage, index) => {
    const record = stage as { operator?: unknown; text?: unknown } | null;
    const operator = typeof record?.operator === "string" ? record.operator : "";
    const text = typeof record?.text === "string" ? record.text.trim() : "";
    const label = `stage ${index + 1}`;

    if (!isKnownStageOperator(operator)) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown aggregation stage operator in ${label}.`,
      });
    }

    // Defense in depth: the client never sends write stages for previews.
    if (isWriteStageOperator(operator)) {
      throw createError({
        statusCode: 400,
        statusMessage: `${operator} writes to a collection and is not executed in previews.`,
      });
    }

    if (!text) {
      throw createError({
        statusCode: 400,
        statusMessage: `Missing value for ${label} (${operator}).`,
      });
    }

    const value = parseShellValueOrBadRequest(
      text,
      `${label} (${operator}) value`,
    );

    return { [operator]: value };
  });
}

/**
 * A failed run mapped to an honest HTTP error: infrastructure problems are
 * not the pipeline's fault and must not read as "your stages are wrong".
 */
function pipelineRunErrorToHttpError(error: unknown) {
  const name = (error as { name?: string }).name ?? "";
  const message = error instanceof Error ? error.message : String(error);

  if (name === "MongoServerSelectionError" || name.startsWith("MongoNetwork")) {
    return createError({
      statusCode: 502,
      statusMessage: "Could not reach the cluster.",
      message,
    });
  }

  // MaxTimeMSExpired: the pipeline hit the preview's server-side time budget.
  if ((error as { code?: number }).code === 50) {
    return createError({
      statusCode: 504,
      statusMessage: "The preview timed out.",
      message: `The pipeline exceeded the ${PREVIEW_TIMEOUT_MS / 1000}s preview budget. Narrow the input or simplify the stages.`,
    });
  }

  return createError({
    statusCode: 400,
    statusMessage: "Could not run the pipeline.",
    message,
  });
}
