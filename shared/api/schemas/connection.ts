import { z } from "zod";
import { mongoUriSchema } from "./collection";

/**
 * Dry-run connect: the connection string on its own, before it is saved or a
 * workspace is opened.
 */
export const testConnectionSchema = z.strictObject({
  uri: mongoUriSchema,
});

/**
 * Closing a cluster's pooled connection. The connection string is what
 * identifies the pool server-side, so it is what disconnecting names.
 */
export const disconnectSchema = z.strictObject({
  uri: mongoUriSchema,
});
