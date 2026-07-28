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

/** Base of every document endpoint: connection plus target collection. */
export const collectionRequestSchema = z.object({
  uri: mongoUriSchema,
  db: z.string().min(1, "Body must include `db` and `collection` names."),
  collection: z.string().min(1, "Body must include `db` and `collection` names."),
});
