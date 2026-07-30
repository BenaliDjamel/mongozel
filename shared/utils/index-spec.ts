/**
 * The key types an index field can be created with. The sort directions are
 * carried as the strings "1" / "-1" so the wire value is one string union;
 * the create endpoint maps them back to numeric directions for the driver.
 */
export const INDEX_FIELD_TYPES = [
  "1",
  "-1",
  "text",
  "2dsphere",
  "hashed",
] as const;

export type IndexFieldType = (typeof INDEX_FIELD_TYPES)[number];
