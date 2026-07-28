import { EJSON } from "bson";
import { parseShellValueText } from "#shared/utils/shell-value-text";

/** A parsed value; the wrapper keeps null and undefined distinguishable
 * from "did not parse". */
export interface ParsedShellValue {
  value: unknown;
}

/**
 * One shell-syntax value ("42", "'text'", "ObjectId('…')", "[1, 2]") parsed
 * into its relaxed-EJSON form — the same grammar the server accepts for
 * whole documents, applied to a single value. Returns undefined when the
 * text does not parse.
 */
export function parseShellValue(text: string): ParsedShellValue | undefined {
  const parsed = parseShellValueText(text);

  if (parsed.outcome !== "value") return undefined;

  const relaxed = EJSON.serialize(
    { value: parsed.value },
    { relaxed: true },
  ) as { value: unknown };

  return { value: relaxed.value };
}
