import { z } from "zod";

export const loginRequestSchema = z.strictObject({
  password: z.string().min(1, "Password is required."),
});
