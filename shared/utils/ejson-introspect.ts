// The single home of the wire's relaxed-EJSON convention: BSON scalars ride
// as single-key, "$"-prefixed wrapper documents ({$oid: "..."}, {$date:
// "..."}), and the FIRST key decides wrapper-vs-document. Both sides of the
// wire interpret payloads through this module — never re-implement the
// "$"-prefix check in place.

/**
 * One relaxed-EJSON value as it crosses the wire: JSON scalars and
 * containers only — BSON scalars are wrapper documents, not instances.
 */
export type EjsonValue =
  | null
  | string
  | number
  | boolean
  | EjsonValue[]
  | { [key: string]: EjsonValue };

/**
 * The wrapper key of a BSON-scalar wrapper object ("$oid", "$date", ...),
 * or undefined for a plain document.
 */
export function bsonTypeOf(value: object): string | undefined {
  const firstKey = Object.keys(value)[0];

  return firstKey?.startsWith("$") ? firstKey : undefined;
}

/**
 * A non-array object whose first key is "$"-prefixed — a BSON scalar in
 * relaxed-EJSON clothing. Plain documents recurse; wrappers are leaves.
 */
export function isEjsonWrapperDocument(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return bsonTypeOf(value) !== undefined;
}

/**
 * The display text a string-valued $oid/$date wrapper carries — the
 * ObjectId hex or the ISO date, with $oid winning when both are present.
 * Undefined for every other value.
 */
export function ejsonScalarText(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }

  const wrapper = value as Record<string, unknown>;

  if (typeof wrapper.$oid === "string") return wrapper.$oid;
  if (typeof wrapper.$date === "string") return wrapper.$date;

  return undefined;
}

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
