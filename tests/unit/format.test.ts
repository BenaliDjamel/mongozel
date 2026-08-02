import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatByteSize,
  formatCount,
  formatRelativeTime,
} from "~/utils/format";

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

describe("formatCount", () => {
  it.each([
    [0, "0 documents"],
    [1, "1 document"],
    [2, "2 documents"],
  ])("agrees the default plural with %i", (count, expected) => {
    expect(formatCount(count, "document")).toBe(expected);
  });

  it("uses the custom plural when the noun does not take a plain s", () => {
    expect(formatCount(1, "index", "indexes")).toBe("1 index");
    expect(formatCount(2, "index", "indexes")).toBe("2 indexes");
  });

  it("keeps locale separators on large counts", () => {
    expect(formatCount(1_000, "document")).toBe("1,000 documents");
  });
});

describe("formatRelativeTime", () => {
  const NOW = new Date("2026-07-30T12:00:00Z").getTime();
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["moments ago", 30_000, "just now"],
    ["minutes", 5 * MINUTE, "5 min ago"],
    ["hours", 3 * HOUR, "3 hr ago"],
    ["one day", DAY, "1 day ago"],
    ["days", 3 * DAY, "3 days ago"],
    ["months", 60 * DAY, "2 months ago"],
    ["years", 800 * DAY, "2 years ago"],
  ])("formats %s compactly", (_label, elapsed, expected) => {
    expect(formatRelativeTime(NOW - elapsed)).toBe(expected);
  });
});
