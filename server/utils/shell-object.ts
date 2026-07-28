import { parseShellValueText } from "#shared/utils/shell-value-text";

/**
 * Shell-syntax text parsed into any BSON value — aggregation stage values
 * may be numbers ($limit), strings ($count) or arrays, not only documents.
 * Throws a 400 carrying the parser's reason when the text does not evaluate.
 */
export function parseShellValueOrBadRequest(
  text: string,
  subject: string,
): unknown {
  const parsed = parseShellValueText(text);

  switch (parsed.outcome) {
    case "value":
      return parsed.value;
    case "empty":
      throw createError({
        statusCode: 400,
        statusMessage: `Invalid ${subject}.`,
        message: `The ${subject} must not be empty.`,
      });
    case "syntax-error":
      throw createError({
        statusCode: 400,
        statusMessage: `Invalid ${subject}.`,
        message: parsed.message,
      });
    case "unevaluable":
      throw createError({
        statusCode: 400,
        statusMessage: `Invalid ${subject}.`,
        message: `The ${subject} could not be evaluated as shell syntax.`,
      });
  }
}

/**
 * Shell-syntax object text ("{ name: 'x', _id: ObjectId('...') }") parsed
 * into real BSON values: a shell value that must additionally be a document,
 * since callers here always target find filters, sorts and documents.
 */
export function parseShellObjectOrBadRequest(
  text: string,
  subject: string,
): Record<string, unknown> {
  const parsed = parseShellValueOrBadRequest(text, subject);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid ${subject}.`,
      message: `A ${subject} must be an object.`,
    });
  }

  return parsed as Record<string, unknown>;
}
