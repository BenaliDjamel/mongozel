import { EJSON } from "bson";
import { z } from "zod";
import { collectionRequestSchema } from "./collection";

/** Matches the largest page size the client offers (25 / 100 / 500). */
const PAGE_LIMIT_MAX = 500;

/** Optional shell-syntax text ("{ a: 1 }"); empty means "not provided". */
const shellTextSchema = z.string().trim().optional();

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
  filter: shellTextSchema,
  project: shellTextSchema,
  sort: shellTextSchema,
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
  document: z.string().trim().min(1, "Body must include the `document` to insert."),
});

export const updateDocumentSchema = collectionRequestSchema.extend({
  id: documentIdSchema("update"),
  document: z
    .string()
    .trim()
    .min(1, "Body must include the replacement `document`."),
});

export const deleteDocumentSchema = collectionRequestSchema.extend({
  id: documentIdSchema("delete"),
});

export const updateManySchema = collectionRequestSchema.extend({
  filter: shellTextSchema,
  update: z.string().trim().min(1, "Body must include the `update` document."),
});

export const deleteManySchema = collectionRequestSchema.extend({
  filter: shellTextSchema,
});

export const exportDocumentsSchema = collectionRequestSchema.extend({
  filter: shellTextSchema,
  project: shellTextSchema,
  sort: shellTextSchema,
  format: z.enum(["json", "csv"], "Body must include `format`: json or csv."),
});
