import { z } from "zod";
import { mongoUriSchema } from "./collection";

/**
 * Dry-run connect: the connection string on its own, before it is saved or a
 * workspace is opened.
 */
export const testConnectionSchema = z.strictObject({
  uri: mongoUriSchema,
});
