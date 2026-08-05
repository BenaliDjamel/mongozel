import { createError } from "h3";

export interface DriverErrorContext {
  /** statusMessage when the operation is the request's fault (400/409). */
  failure: string;
  /** Detail shown for a 504, when the caller has a better story than the
   * driver's ("the preview budget is 10s — narrow the input"). */
  timeoutMessage?: string;
}

/**
 * The one driver-error taxonomy, shared by every endpoint. Infrastructure
 * problems are not the request's fault and must not read as "your query is
 * wrong":
 *
 * - server-selection / network failures → 502
 * - code 50 (MaxTimeMSExpired) or a CSOT
 *   expiry (MongoOperationTimeoutError) → 504
 * - code 11000 (duplicate key)          → 409
 * - anything else                       → 400 with the caller's failure text
 */
export function driverErrorToHttpError(
  error: unknown,
  context: DriverErrorContext,
) {
  const name = (error as { name?: string }).name ?? "";
  const code = (error as { code?: number }).code;
  const message = error instanceof Error ? error.message : String(error);

  if (name === "MongoServerSelectionError" || name.startsWith("MongoNetwork")) {
    return createError({
      statusCode: 502,
      statusMessage: "Could not reach the cluster.",
      message,
    });
  }

  if (code === 50 || name === "MongoOperationTimeoutError") {
    return createError({
      statusCode: 504,
      statusMessage: "The operation timed out.",
      message: context.timeoutMessage ?? message,
    });
  }

  if (code === 11000) {
    return createError({
      statusCode: 409,
      statusMessage: context.failure,
      message,
    });
  }

  return createError({
    statusCode: 400,
    statusMessage: context.failure,
    message,
  });
}
