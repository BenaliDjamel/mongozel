import { describe, expect, it } from "vitest";
import { firstQueryValue } from "~/utils/route-query";

describe("firstQueryValue", () => {
  it.each([
    ["a plain string", "shop", "shop"],
    ["an empty string", "", undefined],
    ["null from a bare ?key", null, undefined],
    ["a missing param", undefined, undefined],
    ["repeated params", ["shop", "analytics"], "shop"],
    ["repeated params with empty leading values", ["", null, "shop"], "shop"],
    ["repeated params that are all empty", ["", null], undefined],
    ["an empty array", [], undefined],
  ] as const)("resolves %s to %j", (_label, value, expected) => {
    expect(firstQueryValue(value)).toBe(expected);
  });
});
