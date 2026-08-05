import {
  ejsonScalarText,
  isEjsonWrapperDocument,
} from "#shared/utils/ejson-introspect";

/*
 * CSV for relaxed-EJSON documents: one column per leaf dot-path, columns in
 * first-seen order across all documents. Nested plain objects flatten into
 * dot paths; arrays and BSON wrappers become one cell (ObjectId its hex,
 * dates their ISO text, the rest JSON) so a row never changes the columns.
 *
 * Collection and rendering are separate entry points because the export
 * endpoint streams: it collects every row (columns are only complete once
 * all documents have been seen), then writes the lines incrementally.
 */

/**
 * The columns discovered so far. `names` carries the first-seen order the
 * header needs; `seen` answers membership in constant time, so a wide export
 * never rescans `names` once per cell. They travel together because either
 * one alone would drift out of sync with the other.
 */
export interface CsvColumns {
  names: string[];
  seen: Set<string>;
}

export function createCsvColumns(): CsvColumns {
  return { names: [], seen: new Set() };
}

/** One document's leaf cells keyed by column, appending newly seen columns. */
export function collectCsvRow(
  document: Record<string, unknown>,
  columns: CsvColumns,
): Map<string, string> {
  const row = new Map<string, string>();

  collectLeafCells(document, "", row, columns);

  return row;
}

export function csvHeaderLine(columns: CsvColumns): string {
  return columns.names.map(escapeCsvCell).join(",");
}

export function csvRowLine(
  columns: CsvColumns,
  row: Map<string, string>,
): string {
  return columns.names
    .map((column) => escapeCsvCell(row.get(column) ?? ""))
    .join(",");
}

function collectLeafCells(
  container: Record<string, unknown>,
  prefix: string,
  row: Map<string, string>,
  columns: CsvColumns,
) {
  for (const [key, value] of Object.entries(container)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (isPlainDocument(value)) {
      collectLeafCells(value as Record<string, unknown>, path, row, columns);
      continue;
    }

    if (!columns.seen.has(path)) {
      columns.seen.add(path);
      columns.names.push(path);
    }

    row.set(path, cellText(value));
  }
}

/** Plain nested documents flatten; BSON wrappers and arrays stay one cell. */
function isPlainDocument(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return !isEjsonWrapperDocument(value);
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";

  switch (typeof value) {
    case "string":
      return guardFormulaInjection(value);
    case "number":
    case "boolean":
      return String(value);
  }

  return ejsonScalarText(value) ?? JSON.stringify(value);
}

/**
 * OWASP CSV-injection mitigation: a stored string starting with = + - or @
 * would execute as a formula in Excel or Sheets, so it gets a leading
 * apostrophe. Applied only where the source value is known to be a string —
 * a number like -5 must serialize untouched.
 */
function guardFormulaInjection(text: string): string {
  if (!/^[=+\-@]/.test(text)) return text;

  return `'${text}`;
}

/** RFC 4180: quote when the cell holds a comma, quote or line break. */
function escapeCsvCell(cell: string): string {
  if (!/[",\n\r]/.test(cell)) return cell;

  return `"${cell.replaceAll('"', '""')}"`;
}
