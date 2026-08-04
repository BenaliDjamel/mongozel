import { EJSON } from "bson";
import { z } from "zod";
import { parseShellValueText } from "../../utils/shell-value-text";
import { collectionRequestSchema } from "./collection";

/** Matches the largest page size the client offers (25 / 100 / 500). */
const PAGE_LIMIT_MAX = 500;

/**
 * Shell-syntax object text ("{ name: 'x', _id: ObjectId('...') }") parsed
 * into real BSON values. Callers here always target filters, sorts and
 * documents, so the value must be an object; the issue carries the parser's
 * reason when the text does not evaluate. Returns null after adding the
 * issue so callers can abort with z.NEVER.
 */
function parseShellObject(
  text: string,
  subject: string,
  ctx: z.core.$RefinementCtx,
): Record<string, unknown> | null {
  const parsed = parseShellValueText(text);

  if (parsed.outcome === "syntax-error") {
    ctx.addIssue({
      code: "custom",
      message: `Invalid ${subject}: ${parsed.message}`,
    });

    return null;
  }

  if (parsed.outcome !== "value") {
    ctx.addIssue({
      code: "custom",
      message: `The ${subject} could not be evaluated as shell syntax.`,
    });

    return null;
  }

  const value = parsed.value;

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    ctx.addIssue({
      code: "custom",
      message: `A ${subject} must be an object.`,
    });

    return null;
  }

  return value as Record<string, unknown>;
}

/**
 * Optional shell-syntax object text, parsed during validation — before any
 * connection is made, so a malformed filter never costs the cluster. Empty
 * or omitted means "not provided": match-all for filters, driver defaults
 * for sorts and projections.
 */
function optionalShellObjectSchema(subject: string) {
  return z
    .string()
    .trim()
    .optional()
    .transform((text, ctx) => {
      if (!text) return undefined;

      return parseShellObject(text, subject, ctx) ?? z.NEVER;
    });
}

/** Required shell-syntax object text, parsed during validation. */
function requiredShellObjectSchema(subject: string, missingMessage: string) {
  return z
    .string()
    .trim()
    .min(1, missingMessage)
    .transform((text, ctx) => parseShellObject(text, subject, ctx) ?? z.NEVER);
}

/**
 * The updateMany document, parsed and guarded here: updateMany takes only
 * atomic operators, and a plain document would be a replace-shaped mistake
 * that MongoDB rejects with a cryptic error.
 */
const atomicUpdateSchema = z
  .string()
  .trim()
  .min(1, "Body must include the `update` document.")
  .transform((text, ctx) => {
    const update = parseShellObject(text, "update document", ctx);

    if (!update) return z.NEVER;

    const operatorKeys = Object.keys(update);

    if (
      operatorKeys.length === 0 ||
      operatorKeys.some((key) => !key.startsWith("$"))
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "The update must use atomic operators, e.g. { $set: { field: value } }.",
      });

      return z.NEVER;
    }

    return update;
  });

/**
 * The target document's relaxed-EJSON `_id`, deserialized to its BSON value
 * during validation — before any connection is made, so a malformed id never
 * needs the cluster. Wrapped in a throwaway object because EJSON only
 * deserializes container roots.
 */
function documentIdSchema(action: "update" | "delete") {
  return z.unknown().transform((value, ctx) => {
    if (value === undefined) {
      ctx.addIssue({
        code: "custom",
        message: `Body must include the \`id\` of the document to ${action}.`,
      });

      return z.NEVER;
    }

    try {
      return (EJSON.deserialize({ id: value }) as { id: unknown }).id;
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: `Invalid document id: ${error instanceof Error ? error.message : String(error)}`,
      });

      return z.NEVER;
    }
  });
}

export const findDocumentsSchema = collectionRequestSchema.extend({
  filter: optionalShellObjectSchema("query filter"),
  project: optionalShellObjectSchema("projection"),
  sort: optionalShellObjectSchema("sort"),
  skip: z
    .number()
    .default(0)
    .transform((value) => Math.max(0, Math.trunc(value))),
  limit: z
    .number()
    .default(20)
    .transform((value) => Math.min(PAGE_LIMIT_MAX, Math.max(1, Math.trunc(value)))),
});

export const insertDocumentSchema = collectionRequestSchema.extend({
  document: requiredShellObjectSchema(
    "document",
    "Body must include the `document` to insert.",
  ),
});

export const updateDocumentSchema = collectionRequestSchema.extend({
  id: documentIdSchema("update"),
  document: requiredShellObjectSchema(
    "document",
    "Body must include the replacement `document`.",
  ),
});

export const deleteDocumentSchema = collectionRequestSchema.extend({
  id: documentIdSchema("delete"),
});

export const updateManySchema = collectionRequestSchema.extend({
  filter: optionalShellObjectSchema("query filter"),
  update: atomicUpdateSchema,
});

export const deleteManySchema = collectionRequestSchema.extend({
  filter: optionalShellObjectSchema("query filter"),
});

export const exportDocumentsSchema = collectionRequestSchema.extend({
  filter: optionalShellObjectSchema("query filter"),
  project: optionalShellObjectSchema("projection"),
  sort: optionalShellObjectSchema("sort"),
  format: z.enum(["json", "csv"], "Body must include `format`: json or csv."),
});
