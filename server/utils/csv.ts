import {
  ejsonScalarText,
  isEjsonWrapperDocument,
} from "#shared/utils/ejson-introspect";

/**
 * CSV for relaxed-EJSON documents: one column per leaf dot-path, columns in
 * first-seen order across all documents. Nested plain objects flatten into
 * dot paths; arrays and BSON wrappers become one cell (ObjectId its hex,
 * dates their ISO text, the rest JSON) so a row never changes the columns.
 */
export function documentsToCsv(documents: Record<string, unknown>[]): string {
  const columns: string[] = [];
  const seenColumns = new Set<string>();
  const rows: Map<string, string>[] = [];

  for (const document of documents) {
    const row = new Map<string, string>();

    collectLeafCells(document, "", row, columns, seenColumns);
    rows.push(row);
  }

  const lines = [columns.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    lines.push(columns.map((column) => escapeCsvCell(row.get(column) ?? "")).join(","));
  }

  return lines.join("\n");
}

/** `columns` keeps first-seen order; `seenColumns` makes membership O(1). */
function collectLeafCells(
  container: Record<string, unknown>,
  prefix: string,
  row: Map<string, string>,
  columns: string[],
  seenColumns: Set<string>,
) {
  for (const [key, value] of Object.entries(container)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (isPlainDocument(value)) {
      collectLeafCells(value as Record<string, unknown>, path, row, columns, seenColumns);
      continue;
    }

    if (!seenColumns.has(path)) {
      seenColumns.add(path);
      columns.push(path);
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
