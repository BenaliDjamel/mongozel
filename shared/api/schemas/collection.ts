import { z } from "zod";

/**
 * The connection string every endpoint requires. Always sent in a POST body —
 * the URI may carry credentials, which must not end up in URLs (access logs,
 * browser history).
 */
export const mongoUriSchema = z
  .string()
  .trim()
  .regex(
    /^mongodb(\+srv)?:\/\//i,
    "Body must include a mongodb:// or mongodb+srv:// connection string as `uri`.",
  );

// Control characters never appear in legitimate names, and letting them
// through would carry them into response headers (the export filename).
const namespaceNameSchema = z
  .string()
  .min(1, "Body must include `db` and `collection` names.")
  // eslint-disable-next-line no-control-regex -- blocking control characters is the point
  .regex(/^[^\u0000-\u001f]+$/, "Names cannot contain control characters.");

/**
 * Base of every database-level endpoint: connection plus target database.
 *
 * Strict on purpose, and `.extend()` carries the strictness into every
 * derived request schema: an unknown key is a client bug (say, a field
 * rename) that `z.object` would silently strip, applying defaults instead
 * of surfacing the mistake.
 */
export const databaseRequestSchema = z.strictObject({
  uri: mongoUriSchema,
  db: namespaceNameSchema,
});

/** Base of every document endpoint: connection plus target collection. */
export const collectionRequestSchema = databaseRequestSchema.extend({
  collection: namespaceNameSchema,
});
