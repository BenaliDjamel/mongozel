import { parseShellValueText } from "#shared/utils/shell-value-text";

/**
 * Shell-syntax object text ("{ name: 'x', _id: ObjectId('...') }") parsed
 * into real BSON values. Callers here always target find filters, sorts and
 * documents, so the value must be an object; a 400 carries the parser's
 * reason when the text does not evaluate.
 */
export function parseShellObjectOrBadRequest(
  text: string,
  subject: string,
): Record<string, unknown> {
  const parsed = parseShellValueText(text);

  switch (parsed.outcome) {
    case "empty":
      throw invalidSubject(subject, `The ${subject} must not be empty.`);
    case "syntax-error":
      throw invalidSubject(subject, parsed.message);
    case "unevaluable":
      throw invalidSubject(
        subject,
        `The ${subject} could not be evaluated as shell syntax.`,
      );
  }

  const value = parsed.value;

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalidSubject(subject, `A ${subject} must be an object.`);
  }

  return value as Record<string, unknown>;
}

function invalidSubject(subject: string, message: string) {
  return createError({
    statusCode: 400,
    statusMessage: `Invalid ${subject}.`,
    message,
  });
}
