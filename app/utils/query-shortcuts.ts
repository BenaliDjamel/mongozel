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

interface ValueTemplate {
  text: string;
  /** Range inside `text` to select after inserting, so typing replaces it. */
  selectionStart: number;
  selectionEnd: number;
}

/** BSON constructor with the caret parked between its empty quotes. */
function constructorTemplate(text: string): ValueTemplate {
  const caret = text.indexOf("''") + 1;

  return { text, selectionStart: caret, selectionEnd: caret };
}

/** Example value selected whole, so the first keystroke replaces it. */
function placeholderTemplate(text: string): ValueTemplate {
  return { text, selectionStart: 0, selectionEnd: text.length };
}

const EMPTY_STRING_TEMPLATE: ValueTemplate = {
  text: '""',
  selectionStart: 1,
  selectionEnd: 1,
};

const VALUE_TEMPLATES: Record<QueryFieldType, ValueTemplate> = {
  ObjectId: constructorTemplate("ObjectId('')"),
  date: constructorTemplate("ISODate('')"),
  UUID: constructorTemplate("UUID('')"),
  binary: EMPTY_STRING_TEMPLATE,
  string: EMPTY_STRING_TEMPLATE,
  number: placeholderTemplate("0"),
  boolean: placeholderTemplate("true"),
  null: placeholderTemplate("null"),
  array: EMPTY_STRING_TEMPLATE,
  object: { text: "{}", selectionStart: 1, selectionEnd: 1 },
  unknown: EMPTY_STRING_TEMPLATE,
};

function valueTemplateFor(sample: unknown): ValueTemplate {
  if (Array.isArray(sample)) return arrayValueTemplate(sample[0]);

  return VALUE_TEMPLATES[queryFieldTypeOf(sample)];
}

/**
 * Array fields get `{ $in: [element] }`: it matches "array contains", and
 * reads as the array the user expects — a bare array literal would demand
 * exact array equality and almost never match.
 */
function arrayValueTemplate(elementSample: unknown): ValueTemplate {
  const element = VALUE_TEMPLATES[queryFieldTypeOf(elementSample)];
  const prefix = "{ $in: [";

  return {
    text: `${prefix}${element.text}] }`,
    selectionStart: prefix.length + element.selectionStart,
    selectionEnd: prefix.length + element.selectionEnd,
  };
}

export interface QueryClauseInsertion {
  query: string;
  selectionStart: number;
  selectionEnd: number;
}

const PLAIN_IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

const WHITESPACE = /\s/;

/**
 * The query with a `field: value` clause appended inside its braces (or bare
 * when there are none — submitting wraps it), plus the selection covering the
 * value placeholder so the user only types the value.
 */
export function insertQueryClause(
  query: string,
  field: QueryField,
): QueryClauseInsertion {
  const key = PLAIN_IDENTIFIER.test(field.path)
    ? field.path
    : `"${field.path}"`;
  const template = valueTemplateFor(field.sample);
  const clause = `${key}: ${template.text}`;

  const { head, tail } = splitBeforeClosingBrace(query);
  const separator = clauseSeparator(head);
  const valueStart = head.length + separator.length + key.length + ": ".length;

  return {
    query: head + separator + clause + tail,
    selectionStart: valueStart + template.selectionStart,
    selectionEnd: valueStart + template.selectionEnd,
  };
}

/**
 * The query with a concrete `field: value` clause appended inside its
 * braces — the context menu's "add field to query". Unlike
 * insertQueryClause there is no placeholder to select: the shell-syntax
 * value text is final.
 */
export function insertQueryValueClause(
  query: string,
  path: string,
  valueText: string,
): string {
  const key = PLAIN_IDENTIFIER.test(path) ? path : `"${path}"`;
  const { head, tail } = splitBeforeClosingBrace(query);
  const separator = clauseSeparator(head);

  return `${head}${separator}${key}: ${valueText}${tail}`;
}

/** New clauses go before the closing brace; its own whitespace is kept. */
function splitBeforeClosingBrace(query: string): {
  head: string;
  tail: string;
} {
  const braceIndex = query.lastIndexOf("}");
  const closesTheQuery =
    braceIndex !== -1 && !query.slice(braceIndex + 1).trim();

  if (!closesTheQuery) return { head: query.trimEnd(), tail: "" };

  let headEnd = braceIndex;

  while (headEnd > 0 && WHITESPACE.test(query[headEnd - 1]!)) headEnd -= 1;

  const tail = query.slice(headEnd);

  return {
    head: query.slice(0, headEnd),
    tail: tail.startsWith("}") ? ` ${tail}` : tail,
  };
}

function clauseSeparator(head: string): string {
  if (!head) return "";
  if (head.endsWith("{") || head.endsWith(",")) return " ";

  return ", ";
}
