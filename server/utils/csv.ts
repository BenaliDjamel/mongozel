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

/** One document's leaf cells keyed by column, appending newly seen columns. */
export function collectCsvRow(
  document: Record<string, unknown>,
  columns: string[],
): Map<string, string> {
  const row = new Map<string, string>();

  collectLeafCells(document, "", row, columns);

  return row;
}

export function csvHeaderLine(columns: string[]): string {
  return columns.map(escapeCsvCell).join(",");
}

export function csvRowLine(
  columns: string[],
  row: Map<string, string>,
): string {
  return columns
    .map((column) => escapeCsvCell(row.get(column) ?? ""))
    .join(",");
}

function collectLeafCells(
  container: Record<string, unknown>,
  prefix: string,
  row: Map<string, string>,
  columns: string[],
) {
  for (const [key, value] of Object.entries(container)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (isPlainDocument(value)) {
      collectLeafCells(value as Record<string, unknown>, path, row, columns);
      continue;
    }

    if (!row.has(path) && !columns.includes(path)) columns.push(path);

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
      return value;
    case "number":
    case "boolean":
      return String(value);
  }

  return ejsonScalarText(value) ?? JSON.stringify(value);
}

/** RFC 4180: quote when the cell holds a comma, quote or line break. */
function escapeCsvCell(cell: string): string {
  if (!/[",\n\r]/.test(cell)) return cell;

  return `"${cell.replaceAll('"', '""')}"`;
}
