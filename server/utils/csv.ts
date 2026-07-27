/**
 * CSV for relaxed-EJSON documents: one column per leaf dot-path, columns in
 * first-seen order across all documents. Nested plain objects flatten into
 * dot paths; arrays and BSON wrappers become one cell (ObjectId its hex,
 * dates their ISO text, the rest JSON) so a row never changes the columns.
 */
export function documentsToCsv(documents: Record<string, unknown>[]): string {
  const columns: string[] = [];
  const rows: Map<string, string>[] = [];

  for (const document of documents) {
    const row = new Map<string, string>();

    collectLeafCells(document, "", row, columns);
    rows.push(row);
  }

  const lines = [columns.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    lines.push(columns.map((column) => escapeCsvCell(row.get(column) ?? "")).join(","));
  }

  return lines.join("\n");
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

  const firstKey = Object.keys(value)[0];

  return firstKey === undefined || !firstKey.startsWith("$");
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

  if (typeof value === "object" && !Array.isArray(value)) {
    const wrapper = value as Record<string, unknown>;

    if (typeof wrapper.$oid === "string") return wrapper.$oid;
    if (typeof wrapper.$date === "string") return wrapper.$date;
  }

  return JSON.stringify(value);
}

/** RFC 4180: quote when the cell holds a comma, quote or line break. */
function escapeCsvCell(cell: string): string {
  if (!/[",\n\r]/.test(cell)) return cell;

  return `"${cell.replaceAll('"', '""')}"`;
}
