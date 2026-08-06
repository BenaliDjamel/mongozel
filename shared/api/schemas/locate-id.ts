import { ObjectId } from "bson";
import { z } from "zod";
import { databaseRequestSchema } from "./collection";

/**
 * "Which collections hold a document with this _id" — the follow-reference
 * lookup behind clickable ObjectId values. The hex text is validated and
 * turned into a real ObjectId during validation, before any connection is
 * made, so a malformed id never costs the cluster.
 */
export const locateIdSchema = databaseRequestSchema.extend({
  objectId: z
    .string()
    .trim()
    .regex(
      /^[0-9a-f]{24}$/i,
      "Body must include `objectId` as 24 hex characters.",
    )
    .transform((hex) => new ObjectId(hex)),
});
