import { z } from "zod";
import { mongoUriSchema } from "./collection";

export const databasesRequestSchema = z.object({
  uri: mongoUriSchema,
});
