import type { QueryField, QueryFieldType } from "./query-fields";
import { queryFieldTypeOf } from "./query-fields";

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
