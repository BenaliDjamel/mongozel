import { EJSON } from "bson";
import { isFilterValid } from "mongodb-query-parser";

/** A parsed value; the wrapper keeps null and undefined distinguishable
 * from "did not parse". */
export interface ParsedShellValue {
  value: unknown;
}

/**
 * One shell-syntax value ("42", "'text'", "ObjectId('…')", "[1, 2]") parsed
 * into its relaxed-EJSON form — the same grammar the server accepts for
 * whole documents, applied to a single value. Returns undefined when the
 * text does not parse. The parentheses keep the text a single expression,
 * and the key-count check rejects anything that still smuggled fields in.
 */
export function parseShellValue(text: string): ParsedShellValue | undefined {
  const trimmed = text.trim();

  if (!trimmed) return undefined;

  const parsed = isFilterValid(`{ value: (${trimmed}) }`);

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return undefined;
  }

  const keys = Object.keys(parsed);

  if (keys.length !== 1 || keys[0] !== "value") return undefined;

  const relaxed = EJSON.serialize(parsed, { relaxed: true }) as {
    value: unknown;
  };

  return { value: relaxed.value };
}
