import { parseFilter } from "mongodb-query-parser";

/**
 * Shell-syntax object text ("{ name: 'x', _id: ObjectId('...') }") parsed
 * into real BSON values by the same parser Compass uses. Throws a 400 when
 * the text does not parse — or parses to a bare expression ("42") or an
 * array, since callers always need a document.
 */
export function parseShellObjectOrBadRequest(
  text: string,
  subject: string,
): Record<string, unknown> {
  let parsed: unknown;

  try {
    parsed = parseFilter(text);
  } catch (error) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid ${subject}.`,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid ${subject}.`,
      message: `A ${subject} must be an object.`,
    });
  }

  return parsed as Record<string, unknown>;
}
