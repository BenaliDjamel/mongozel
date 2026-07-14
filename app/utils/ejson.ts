export interface RenderedEjsonValue {
  text: string;
  class: string;
}

/**
 * Whether a relaxed-EJSON value expands into child rows (plain objects and
 * arrays). $-prefixed wrappers ({$oid}, {$date}, ...) are scalar BSON types.
 */
export function isExpandableEjson(value: unknown): boolean {
  if (Array.isArray(value)) return true;
  if (typeof value !== "object" || value === null) return false;

  return !Object.keys(value)[0]?.startsWith("$");
}

/** Compass-like display text and color for one relaxed-EJSON value. */
export function renderEjsonValue(value: unknown): RenderedEjsonValue {
  if (value === null) return { text: "null", class: "text-dimmed" };
  if (typeof value === "string")
    return { text: `"${value}"`, class: "text-emerald-400" };
  if (typeof value === "number")
    return { text: String(value), class: "text-sky-400" };
  if (typeof value === "boolean")
    return { text: String(value), class: "text-fuchsia-400" };

  if (Array.isArray(value))
    return { text: `Array (${value.length})`, class: "text-dimmed italic" };

  if (typeof value === "object") {
    const o = value as Record<string, unknown>;

    if (typeof o.$oid === "string")
      return { text: `ObjectId('${o.$oid}')`, class: "text-red-400" };
    if ("$date" in o) {
      // Out-of-range dates arrive as {$date: {$numberLong}}.
      const d = o.$date as string | { $numberLong: string };
      return {
        text: typeof d === "string" ? d : d.$numberLong,
        class: "text-sky-400",
      };
    }
    if (typeof o.$numberLong === "string")
      return { text: o.$numberLong, class: "text-sky-400" };
    if (typeof o.$numberDecimal === "string")
      return { text: o.$numberDecimal, class: "text-sky-400" };
    if ("$binary" in o) return { text: "Binary", class: "text-dimmed italic" };
    // Remaining rare EJSON wrappers ($timestamp, $regularExpression, ...).
    if (Object.keys(o)[0]?.startsWith("$"))
      return { text: JSON.stringify(o), class: "text-toned" };

    return { text: "Object", class: "text-dimmed italic" };
  }

  return { text: String(value), class: "text-toned" };
}
