/**
 * Human-readable BSON type name of one relaxed-EJSON value, shown beside a
 * field while it is edited. Plain JS numbers stay "Number": relaxed EJSON
 * folds Int32 and Double together, so a finer claim would be a guess.
 */
export function ejsonTypeName(value: unknown): string {
  if (value === null) return "Null";

  switch (typeof value) {
    case "string":
      return "String";
    case "number":
      return "Number";
    case "boolean":
      return "Boolean";
  }

  if (Array.isArray(value)) return "Array";

  if (typeof value === "object") {
    switch (bsonTypeOf(value)) {
      case undefined:
        return "Object";
      case "$oid":
        return "ObjectId";
      case "$date":
        return "Date";
      case "$numberLong":
        return "Int64";
      case "$numberDecimal":
        return "Decimal128";
      case "$binary":
        return "Binary";
      case "$regularExpression":
        return "RegExp";
      case "$timestamp":
        return "Timestamp";
      default:
        return "BSON";
    }
  }

  // undefined, bigint, ... — never produced by EJSON, but harmless to name.
  return "Unknown";
}
