import { z } from "zod";
import { INDEX_FIELD_TYPES } from "../../utils/index-spec";
import { parseShellValueText } from "../../utils/shell-value-text";
import { collectionRequestSchema } from "./collection";

/** MongoDB's compound-index limit. */
const INDEX_FIELD_COUNT_MAX = 32;

const indexFieldSchema = z.strictObject({
  field: z.string().trim().min(1, "Every index field needs a name."),
  type: z.enum(INDEX_FIELD_TYPES, "Unknown index field type."),
});

/**
 * The optional partial-filter text parsed into a real filter document during
 * validation — a malformed filter never needs the cluster. Empty text means
 * "no partial filter" and validates to undefined.
 */
const partialFilterSchema = z
  .string()
  .trim()
  .optional()
  .transform((text, ctx) => {
    if (!text) return undefined;

    const parsed = parseShellValueText(text);

    if (parsed.outcome !== "value") {
      ctx.addIssue({
        code: "custom",
        message:
          parsed.outcome === "syntax-error"
            ? `Invalid partial filter: ${parsed.message}`
            : "Invalid partial filter.",
      });

      return z.NEVER;
    }

    if (
      typeof parsed.value !== "object" ||
      parsed.value === null ||
      Array.isArray(parsed.value)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "The partial filter must be an object.",
      });

      return z.NEVER;
    }

    return parsed.value as Record<string, unknown>;
  });

export const listIndexesSchema = collectionRequestSchema;

export const createIndexSchema = collectionRequestSchema.extend({
  /** Key parts in index order — order is the index, for compound keys. */
  fields: z
    .array(indexFieldSchema)
    .min(1, "An index needs at least one field.")
    .max(
      INDEX_FIELD_COUNT_MAX,
      `An index may have at most ${INDEX_FIELD_COUNT_MAX} fields.`,
    )
    .refine(
      (fields) => new Set(fields.map((entry) => entry.field)).size === fields.length,
      "Each field may appear in the index only once.",
    ),
  /** Optional custom index name; empty means "let the server derive one". */
  name: z
    .string()
    .trim()
    // eslint-disable-next-line no-control-regex -- blocking control characters is the point
    .regex(/^[^\u0000-\u001f]*$/, "The index name cannot contain control characters.")
    .optional()
    .transform((value) => value || undefined),
  unique: z.boolean().default(false),
  sparse: z.boolean().default(false),
  /** TTL: documents expire this many seconds after the indexed date. */
  expireAfterSeconds: z
    .number()
    .optional()
    .transform((value) =>
      value === undefined ? undefined : Math.max(0, Math.trunc(value)),
    ),
  partialFilter: partialFilterSchema,
});

export const dropIndexSchema = collectionRequestSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, "Body must include the `name` of the index to drop.")
    // "*" is the driver's drop-them-all sentinel — far too sharp an edge to
    // expose over the wire — and _id_ is rejected by the server anyway;
    // refusing both here keeps the mistakes off the cluster entirely.
    .refine((name) => name !== "*", "Dropping every index at once is not supported.")
    .refine((name) => name !== "_id_", "The _id index cannot be dropped."),
});
