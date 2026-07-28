import { bsonTypeOf } from "#shared/utils/ejson-introspect";
import { collectFieldSamples } from "./ejson";

/** A queryable field of the collection: its path and a value seen there. */
export interface QueryField {
  path: string;
  sample: unknown;
}

/** Shown next to each field in the picker; decides the value template. */
export type QueryFieldType =
  | "ObjectId"
  | "date"
  | "UUID"
  | "binary"
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "array"
  | "object"
  | "unknown";

const UUID_BINARY_SUBTYPE = "04";

export function queryFieldTypeOf(sample: unknown): QueryFieldType {
  if (sample === null) return "null";
  if (Array.isArray(sample)) return "array";

  switch (typeof sample) {
    case "string":
      return "string";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
  }

  if (typeof sample !== "object") return "unknown";

  switch (bsonTypeOf(sample)) {
    case undefined:
      return "object";
    case "$oid":
      return "ObjectId";
    case "$date":
      return "date";
    case "$numberLong":
    case "$numberDecimal":
      return "number";
    case "$binary": {
      const subType = (sample as { $binary?: { subType?: string } }).$binary
        ?.subType;

      return subType === UUID_BINARY_SUBTYPE ? "UUID" : "binary";
    }
    default:
      return "unknown";
  }
}

/**
 * Picker order: plain properties come alphabetically first, then each object
 * followed by its own fields — applied at every nesting level, so subtrees
 * read the same way as the top level.
 */
export function sortQueryFields(fields: QueryField[]): QueryField[] {
  const containers = new Set<string>();

  for (const field of fields) {
    const segments = field.path.split(".");

    for (let i = 1; i < segments.length; i += 1) {
      containers.add(segments.slice(0, i).join("."));
    }

    if (queryFieldTypeOf(field.sample) === "object") containers.add(field.path);
  }

  return [...fields].sort((a, b) =>
    compareFieldPaths(a.path.split("."), b.path.split("."), containers),
  );
}

function compareFieldPaths(
  a: string[],
  b: string[],
  containers: Set<string>,
): number {
  const shared = Math.min(a.length, b.length);

  for (let i = 0; i < shared; i += 1) {
    if (a[i] === b[i]) continue;

    const aRank = containers.has(a.slice(0, i + 1).join(".")) ? 1 : 0;
    const bRank = containers.has(b.slice(0, i + 1).join(".")) ? 1 : 0;

    return aRank - bRank || a[i]!.localeCompare(b[i]!);
  }

  // Same prefix: the parent object comes right before its fields.
  return a.length - b.length;
}

/** Field samples of a whole document batch, e.g. an aggregation preview. */
export function collectDocumentsFieldSamples(
  documents: Record<string, unknown>[],
): Map<string, unknown> {
  const samples = new Map<string, unknown>();

  for (const document of documents) {
    collectFieldSamples(document, "", samples);
  }

  return samples;
}

/** A samples map as picker-ordered fields — the shape the query bars consume. */
export function queryFieldsFromSamples(
  samples: Map<string, unknown>,
): QueryField[] {
  return sortQueryFields(
    [...samples.entries()].map(([path, sample]) => ({ path, sample })),
  );
}
