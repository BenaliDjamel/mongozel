import type { LocationQueryValue } from "vue-router";

/**
 * Extracts one usable string from a route query param, which vue-router types
 * as string, string[] (repeated ?key=) or null (bare ?key). The first
 * non-empty string wins; anything else counts as the param being absent.
 */
export function firstQueryValue(
  value: LocationQueryValue | LocationQueryValue[] | undefined,
): string | undefined {
  const candidates = Array.isArray(value) ? value : [value];

  return candidates.find(
    (candidate): candidate is string =>
      typeof candidate === "string" && candidate.length > 0,
  );
}
