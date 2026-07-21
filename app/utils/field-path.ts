/**
 * Value at a dot-notation path of a relaxed-EJSON document; array elements
 * are addressed by their index segment ("tags.0"), matching how the
 * document trees name their rows. Undefined when any segment is missing.
 */
export function resolveFieldPath(
  document: Record<string, unknown>,
  path: string,
): unknown {
  let current: unknown = document;

  for (const segment of path.split(".")) {
    if (Array.isArray(current)) {
      current = current[Number(segment)];
    } else if (typeof current === "object" && current !== null) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }

  return current;
}
