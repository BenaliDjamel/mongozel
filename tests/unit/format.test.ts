import { describe, expect, it } from "vitest";
import { formatByteSize } from "~/utils/format";

describe("formatByteSize", () => {
  it("keeps sub-kilobyte counts as exact bytes", () => {
    expect(formatByteSize(0)).toBe("0 B");
    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(1023)).toBe("1023 B");
  });

  it("scales through the units with one decimal", () => {
    expect(formatByteSize(1024)).toBe("1.0 KB");
    expect(formatByteSize(1536)).toBe("1.5 KB");
    expect(formatByteSize(20_480)).toBe("20.0 KB");
    expect(formatByteSize(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatByteSize(3 * 1024 ** 3)).toBe("3.0 GB");
  });

  it("treats a negative count as zero instead of looping units", () => {
    expect(formatByteSize(-10)).toBe("0 B");
  });
});
