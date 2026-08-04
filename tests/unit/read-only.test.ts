import { afterEach, describe, expect, it, vi } from "vitest";
import { isInstanceReadOnly } from "~~/server/utils/read-only";

describe("isInstanceReadOnly", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["1", "true", "yes", "no"])(
    "is enabled by any non-empty MONGOZEL_READONLY, e.g. %j",
    (value) => {
      vi.stubEnv("MONGOZEL_READONLY", value);

      expect(isInstanceReadOnly()).toBe(true);
    },
  );

  it("is disabled when the variable is unset or blank", () => {
    vi.stubEnv("MONGOZEL_READONLY", "");

    expect(isInstanceReadOnly()).toBe(false);

    vi.stubEnv("MONGOZEL_READONLY", "   ");

    expect(isInstanceReadOnly()).toBe(false);
  });
});
