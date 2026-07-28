import { EJSON } from "bson";
import type { Document } from "mongodb";
import { aggregatePreviewSchema } from "#shared/api/schemas/aggregate";
import type { AggregatePreviewResult } from "#shared/types/database";

// A preview must never hang the UI behind a runaway $group or $sort.
const PREVIEW_TIMEOUT_MS = 10_000;

export default defineMongoHandler({
  schema: aggregatePreviewSchema,
  failure: "Could not run the pipeline.",
  timeoutMessage: `The pipeline exceeded the ${PREVIEW_TIMEOUT_MS / 1000}s preview budget. Narrow the input or simplify the stages.`,
  run: async ({ event, client, body }): Promise<AggregatePreviewResult> => {
    // The trailing $limit turns the pipeline into a sample: enough documents
    // to preview the stage's output without streaming the full result.
    const pipeline: Document[] = [...body.stages, { $limit: body.sampleSize }];

    const collection = client.db(body.db).collection(body.collection);

    // A gone client aborts the aggregation: when the browser cancels a
    // superseded preview, its run must not keep working the cluster. The
    // response's "close" is the abort signal — the request's fires when the
    // body finishes parsing, long before the aggregation runs — and after a
    // normal completion writableEnded is already true, so nothing aborts.
    const abort = new AbortController();

    event.node.res.once("close", () => {
      if (!event.node.res.writableEnded) abort.abort();
    });

    const documents = await collection
      .aggregate(pipeline, {
        maxTimeMS: PREVIEW_TIMEOUT_MS,
        allowDiskUse: true,
        signal: abort.signal,
      })
      .toArray();

    return {
      // Relaxed EJSON keeps BSON types distinguishable on the client
      // (ObjectId -> {$oid}, Date -> {$date}) while numbers stay plain.
      documents: documents.map(
        (document) =>
          EJSON.serialize(document, { relaxed: true }) as Record<string, unknown>,
      ),
    };
  },
});
