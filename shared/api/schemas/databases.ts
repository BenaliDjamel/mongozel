import { z } from "zod";
import { mongoUriSchema } from "./collection";

export const databasesRequestSchema = z.strictObject({
  uri: mongoUriSchema,
});
