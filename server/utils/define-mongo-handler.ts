import type { H3Event } from "h3";
import { isError } from "h3";
import type { MongoClient } from "mongodb";
import { MongoError } from "mongodb";
import type { z, ZodError, ZodType } from "zod";

interface MongoHandlerContext<Body> {
  event: H3Event;
  client: MongoClient;
  body: Body;
}

interface MongoHandlerOptions<Schema extends ZodType<{ uri: string }>, Result> {
  /** Validates and shapes the body; runs before any connection is made. */
  schema: Schema;
  /** statusMessage when the driver rejects the operation (400/409). */
  failure: string;
  /** Detail shown when the operation hits a server-side time budget (504). */
  timeoutMessage?: string;
  run: (context: MongoHandlerContext<z.output<Schema>>) => Promise<Result>;
}

/**
 * Every Mongo endpoint has the same spine: validate → connect → run → map
 * driver errors. Endpoints are POST throughout — the connection string may
 * carry credentials, which must not end up in URLs (access logs, browser
 * history).
 */
export function defineMongoHandler<
  Schema extends ZodType<{ uri: string }>,
  Result,
>(options: MongoHandlerOptions<Schema, Result>) {
  return defineEventHandler(async (event): Promise<Result> => {
    const body = await readValidatedBody(event, (raw) => {
      const result = options.schema.safeParse(raw ?? {});

      if (!result.success) {
        // h3 rewrites any thrown statusMessage to "Validation Error";
        // only `message` survives to the client.
        throw createError({
          statusCode: 400,
          message: validationMessage(result.error),
        });
      }

      return result.data;
    });

    // The schema already guaranteed a mongodb:// uri; connect failures map
    // through the same driver-error taxonomy as everything else (502).
    let client: MongoClient;

    try {
      client = await getMongoClient(body.uri);
    } catch (error) {
      throw driverErrorToHttpError(error, { failure: options.failure });
    }

    try {
      return await options.run({ event, client, body });
    } catch (error) {
      // Handler-authored HTTP errors (404s, guards) pass through untouched.
      if (isError(error)) throw error;

      // Only driver rejections are the request's fault. Anything else is a
      // bug in the handler and must stay a logged 500, not a 400 wearing
      // Node internals as its message.
      const isDriverError =
        error instanceof MongoError ||
        !!(error as { name?: string }).name?.startsWith("Mongo");

      if (!isDriverError) throw error;

      throw driverErrorToHttpError(error, {
        failure: options.failure,
        timeoutMessage: options.timeoutMessage,
      });
    }
  });
}

/** The first issue as one human-readable line, path-prefixed when it has one. */
function validationMessage(error: ZodError): string {
  const issue = error.issues[0];

  if (!issue) return "Invalid request body.";

  const path = issue.path.join(".");

  return path ? `${path}: ${issue.message}` : issue.message;
}
