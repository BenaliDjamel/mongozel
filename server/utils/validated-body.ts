import type { H3Event } from "h3";
import type { z, ZodError, ZodType } from "zod";

/**
 * Body validation as every endpoint does it: the wire schema decides the
 * shape, and a rejected body becomes one human-readable 400. Shared so an
 * endpoint that cannot use `defineMongoHandler` — disconnecting, which must
 * not open a connection — still speaks the same contract.
 */
export async function readValidatedRequestBody<Schema extends ZodType>(
  event: H3Event,
  schema: Schema,
): Promise<z.output<Schema>> {
  return readValidatedBody(event, (raw) => {
    const result = schema.safeParse(raw ?? {});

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
}

/** The first issue as one human-readable line, path-prefixed when it has one. */
function validationMessage(error: ZodError): string {
  const issue = error.issues[0];

  if (!issue) return "Invalid request body.";

  const path = issue.path.join(".");

  return path ? `${path}: ${issue.message}` : issue.message;
}
