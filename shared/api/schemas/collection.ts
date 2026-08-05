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

/** Base of every document endpoint: connection plus target collection. */
export const collectionRequestSchema = z.object({
  uri: mongoUriSchema,
  db: namespaceNameSchema,
  collection: namespaceNameSchema,
});
