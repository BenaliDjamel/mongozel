import { bsonTypeOf, ejsonScalarText } from "#shared/utils/ejson-introspect";

/** What the document tree shows for one field value. */
export interface EjsonDisplay {
  text: string;
  colorClass: string;
}

// Theme-aware syntax tokens defined in main.css; soft on dark, AA on light.
const styles = {
  null: "text-dimmed",
  string: "text-doc-string",
  stringLong: "text-doc-string-long",
  number: "text-doc-number",
  boolean: "text-doc-boolean",
  objectId: "text-doc-object-id",
  container: "italic text-dimmed",
  other: "text-toned",
} as const;

/**
 * Where a displayed value stops being a token and starts being prose. Past
 * it the field tree previews the value truncated, and a string switches to
 * the calmer of the two string colors.
 */
export const LONG_VALUE_LENGTH = 120;

/** Measured on the displayed text, quotes included, so the color and the
 * truncation agree on which values are long. */
function stringColorClass(text: string): string {
  return text.length > LONG_VALUE_LENGTH ? styles.stringLong : styles.string;
}

/** Plain objects and arrays expand into child rows; everything else is a leaf. */
export function isExpandableEjson(value: unknown): boolean {
  if (Array.isArray(value)) return true;

  return typeof value === "object" && value !== null && !bsonTypeOf(value);
}

/** One child of an expandable container, as the tree views render it. */
export interface EjsonChildEntry {
  /** Property name of an object entry; element index of an array entry. */
  key: string;
  /** Object entries carry their property name; array elements are unnamed. */
  name?: string;
  value: unknown;
  /** Last entry of its container — no trailing comma in the JSON view. */
  last: boolean;
}

/** Children of an expandable relaxed-EJSON container, in document order. */
export function ejsonChildEntries(container: unknown): EjsonChildEntry[] {
  if (Array.isArray(container)) {
    return container.map((item, index) => ({
      key: String(index),
      value: item,
      last: index === container.length - 1,
    }));
  }

  const entries = Object.entries(container as Record<string, unknown>);

  return entries.map(([name, value], index) => ({
    key: name,
    name,
    value,
    last: index === entries.length - 1,
  }));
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

/**
 * Stable list identity of a relaxed-EJSON document: its ObjectId when it has
 * one, any other `_id` as JSON, else the caller's fallback (typically the
 * list position). Keeps per-card state (tree expansion) from bleeding onto a
 * different document reusing the same v-for slot.
 */
export function documentIdentityKey(
  document: Record<string, unknown>,
  fallback: string | number,
): string {
  const scalarText = ejsonScalarText(document._id);

  if (scalarText !== undefined) return scalarText;
  if (document._id !== undefined) return JSON.stringify(document._id);

  return String(fallback);
}

/**
 * Hex of an ObjectId value that can be followed to the document it
 * references — undefined for every other value and for the root _id,
 * which would only lead back to the document it identifies. Both tree
 * renderers decide the follow-reference affordance through this.
 */
export function followableObjectId(
  path: string,
  value: unknown,
): string | undefined {
  if (path === "_id") return undefined;

  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }

  if (bsonTypeOf(value) !== "$oid") return undefined;

  const hex = (value as { $oid: unknown }).$oid;

  return typeof hex === "string" ? hex : undefined;
}

/** Compass-like display for one relaxed-EJSON value. */
export function displayEjsonValue(value: unknown): EjsonDisplay {
  if (value === null) return { text: "null", colorClass: styles.null };

  switch (typeof value) {
    case "string": {
      const text = `"${value}"`;

      return { text, colorClass: stringColorClass(text) };
    }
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

/**
 * Compact JSON for a leaf of the JSON tree view: scalars, empty containers,
 * and BSON-scalar wrappers — {$oid: ...} stays on one line instead of
 * expanding into a subtree, so ids and dates read whole.
 */
export function displayEjsonJsonLeaf(value: unknown): EjsonDisplay {
  if (value === null) return { text: "null", colorClass: styles.null };

  switch (typeof value) {
    case "string": {
      // JSON.stringify escapes quotes and control characters properly.
      const text = JSON.stringify(value);

      return { text, colorClass: stringColorClass(text) };
    }
    case "number":
      return { text: String(value), colorClass: styles.number };
    case "boolean":
      return { text: String(value), colorClass: styles.boolean };
  }

  if (typeof value === "object") {
    return { text: JSON.stringify(value), colorClass: jsonWrapperColor(value) };
  }

  // undefined, bigint, ... — never produced by EJSON, but harmless to show.
  return { text: String(value), colorClass: styles.other };
}

/** The wrapper keeps its raw JSON text but is tinted like the value it wraps. */
function jsonWrapperColor(wrapper: object): string {
  switch (bsonTypeOf(wrapper)) {
    case "$oid":
      return styles.objectId;
    case "$date":
    case "$numberLong":
    case "$numberDecimal":
      return styles.number;
    default:
      // {}, [], $binary, $timestamp, ... — neutral, like the brackets.
      return styles.other;
  }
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
