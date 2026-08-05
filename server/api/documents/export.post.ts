import type { ServerResponse } from "node:http";
import type { FindCursor } from "mongodb";
import { exportDocumentsSchema } from "#shared/api/schemas/documents";

/** Enough for a dev tool's export; beyond this, mongoexport is the answer. */
const EXPORT_LIMIT_MAX = 100_000;

// Generous enough to walk EXPORT_LIMIT_MAX documents, bounded so a runaway
// query cannot occupy the cluster indefinitely.
const EXPORT_TIMEOUT_MS = 60_000;

export default defineMongoHandler({
  schema: exportDocumentsSchema,
  failure: "Could not run the export query.",
  timeoutMessage: `The export exceeded the ${EXPORT_TIMEOUT_MS / 1000}s budget. Narrow the filter or use mongoexport.`,
  run: async ({ event, client, body }): Promise<void> => {
    const { filter, projection, sort } = parseFindOptions(body);

    // A gone client aborts the scan: a cancelled download must not keep
    // walking the cluster. The response's "close" is the abort signal — the
    // request's fires when the body finishes parsing, and after a normal
    // completion writableEnded is already true, so nothing aborts.
    const abort = new AbortController();

    event.node.res.once("close", () => {
      if (!event.node.res.writableEnded) abort.abort();
    });

    const cursor = client
      .db(body.db)
      .collection(body.collection)
      .find(filter, {
        projection,
        sort,
        limit: EXPORT_LIMIT_MAX,
        // timeoutMS, not maxTimeMS: with CSOT on the client, the driver
        // overwrites an explicit maxTimeMS with the client-level remaining
        // budget, which is shorter than an export needs.
        timeoutMS: EXPORT_TIMEOUT_MS,
        signal: abort.signal,
      });

    setResponseHeader(
      event,
      "content-type",
      body.format === "json"
        ? "application/json; charset=utf-8"
        : "text/csv; charset=utf-8",
    );
    setResponseHeader(
      event,
      "content-disposition",
      contentDispositionAttachment(`${body.collection}.${body.format}`),
    );

    try {
      if (body.format === "json") {
        await streamJsonArray(event.node.res, cursor);
      } else {
        await streamCsv(event.node.res, cursor, abort.signal);
      }

      event.node.res.end();
    } catch (error) {
      // A cancelled download is nobody's fault: the client is gone, so
      // there is no one left to answer.
      if (abort.signal.aborted) return;

      // Once body bytes are out, so is the 200 status line — an HTTP error
      // can no longer be delivered. Cut the socket so the client sees a
      // failed download instead of a silently truncated file.
      if (event.node.res.headersSent) {
        event.node.res.destroy();
        return;
      }

      // The attachment header was staged for a success body; the error
      // response defineMongoHandler produces must not download as a file.
      removeResponseHeader(event, "content-disposition");

      throw error;
    }
  },
});

/**
 * Backpressure-aware write: waits for "drain" when the buffer is full.
 * "close" also settles — a vanished client never drains, and the abort
 * wiring stops the iteration right after.
 */
function writeChunk(response: ServerResponse, chunk: string): Promise<void> {
  // A destroyed response (the client vanished mid-write) swallows the chunk
  // instead of raising a stream error; the abort checks stop the iteration.
  if (response.destroyed) return Promise.resolve();

  if (response.write(chunk)) return Promise.resolve();

  return new Promise((resolve) => {
    const settle = () => {
      response.off("drain", settle);
      response.off("close", settle);
      resolve();
    };

    response.once("drain", settle);
    response.once("close", settle);
  });
}

/**
 * A streamed JSON array, one relaxed-EJSON line per document — never the
 * whole result set in memory at once.
 */
async function streamJsonArray(
  response: ServerResponse,
  cursor: FindCursor,
): Promise<void> {
  let hasPrecedingDocument = false;

  for await (const document of cursor) {
    const line = JSON.stringify(serializeRelaxedDocument(document));

    await writeChunk(
      response,
      hasPrecedingDocument ? `,\n${line}` : `[\n${line}`,
    );

    hasPrecedingDocument = true;
  }

  await writeChunk(response, hasPrecedingDocument ? "\n]" : "[]");
}

/**
 * Columns are discovered across all documents, so the header cannot lead a
 * single streamed pass: collect one compact row Map per document while
 * discovering, then write the lines incrementally instead of building one
 * giant string.
 */
async function streamCsv(
  response: ServerResponse,
  cursor: FindCursor,
  signal: AbortSignal,
): Promise<void> {
  const columns = createCsvColumns();
  const rows: Map<string, string>[] = [];

  for await (const document of cursor) {
    rows.push(collectCsvRow(serializeRelaxedDocument(document), columns));
  }

  await writeChunk(response, csvHeaderLine(columns));

  for (const row of rows) {
    if (signal.aborted) return;

    await writeChunk(response, `\n${csvRowLine(columns, row)}`);
  }
}
