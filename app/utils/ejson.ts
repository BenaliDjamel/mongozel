/** What the document tree shows for one field value. */
export interface EjsonDisplay {
  text: string;
  colorClass: string;
}

const styles = {
  null: "text-dimmed",
  string: "text-emerald-400",
  number: "text-sky-400",
  boolean: "text-fuchsia-400",
  objectId: "text-red-400",
  container: "italic text-dimmed",
  other: "text-toned",
} as const;

/**
 * Relaxed EJSON represents BSON scalars that JSON lacks as single-key,
 * "$"-prefixed wrapper objects, e.g. {$oid: "..."} or {$date: "..."}.
 * Returns that key ("$oid", ...), or undefined for a plain document.
 */
export function bsonTypeOf(value: object): string | undefined {
  const firstKey = Object.keys(value)[0];

  return firstKey?.startsWith("$") ? firstKey : undefined;
}

/** Plain objects and arrays expand into child rows; everything else is a leaf. */
export function isExpandableEjson(value: unknown): boolean {
  if (Array.isArray(value)) return true;

  return typeof value === "object" && value !== null && !bsonTypeOf(value);
}

/**
 * Dot-notation paths of every field in a relaxed-EJSON document, e.g.
 * "kpi.windows_ncpu", each mapped to a sample value seen there. Array
 * elements contribute their fields without an index segment, matching how
 * MongoDB queries address them. A null sample is upgraded when a later
 * document carries a real value for the same path.
 */
export function collectFieldSamples(
  document: Record<string, unknown>,
  prefix = "",
  samples = new Map<string, unknown>(),
): Map<string, unknown> {
  for (const [key, value] of Object.entries(document)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (!samples.has(path) || samples.get(path) === null) {
      samples.set(path, value);
    }

    collectChildFieldSamples(value, path, samples);
  }

  return samples;
}

function collectChildFieldSamples(
  value: unknown,
  path: string,
  samples: Map<string, unknown>,
) {
  if (Array.isArray(value)) {
    for (const item of value) collectChildFieldSamples(item, path, samples);

    return;
  }

  if (isExpandableEjson(value)) {
    collectFieldSamples(value as Record<string, unknown>, path, samples);
  }
}

/** Compass-like display for one relaxed-EJSON value. */
export function displayEjsonValue(value: unknown): EjsonDisplay {
  if (value === null) return { text: "null", colorClass: styles.null };

  switch (typeof value) {
    case "string":
      return { text: `"${value}"`, colorClass: styles.string };
    case "number":
      return { text: String(value), colorClass: styles.number };
    case "boolean":
      return { text: String(value), colorClass: styles.boolean };
  }

  if (Array.isArray(value))
    return { text: `Array (${value.length})`, colorClass: styles.container };

  if (typeof value === "object")
    return (
      displayBsonScalar(value) ?? { text: "Object", colorClass: styles.container }
    );

  // undefined, bigint, ... — never produced by EJSON, but harmless to show.
  return { text: String(value), colorClass: styles.other };
}

/** Display for a BSON-scalar wrapper object; undefined for a plain document. */
function displayBsonScalar(wrapper: object): EjsonDisplay | undefined {
  const bsonType = bsonTypeOf(wrapper);
  if (!bsonType) return undefined;

  const inner = (wrapper as Record<string, unknown>)[bsonType];

  switch (bsonType) {
    case "$oid":
      return { text: `ObjectId('${inner}')`, colorClass: styles.objectId };
    case "$date": {
      // Dates outside 1970–9999 arrive as {$date: {$numberLong: "..."}}.
      const date =
        typeof inner === "string"
          ? inner
          : (inner as { $numberLong: string }).$numberLong;

      return { text: date, colorClass: styles.number };
    }
    case "$numberLong":
    case "$numberDecimal":
      return { text: String(inner), colorClass: styles.number };
    case "$binary":
      return { text: "Binary", colorClass: styles.container };
    default:
      // $timestamp, $regularExpression, ... — raw until worth special-casing.
      return { text: JSON.stringify(wrapper), colorClass: styles.other };
  }
}
