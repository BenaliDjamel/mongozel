import { describe, expect, it } from "vitest";

import { parseShellValueText } from "#shared/utils/shell-value-text";
import { collectFieldSamples, documentIdentityKey } from "~/utils/ejson";

/**
 * Characterization tests: these pin the behavior the modules have today,
 * including quirks, so a later refactor can be verified against them.
 */

function expectValueOutcome(text: string): unknown {
  const parse = parseShellValueText(text);

  expect(parse.outcome).toBe("value");

  return (parse as { outcome: "value"; value: unknown }).value;
}

describe("parseShellValueText", () => {
  describe("empty outcome", () => {
    it("returns empty for the empty string", () => {
      expect(parseShellValueText("")).toEqual({ outcome: "empty" });
    });

    it("returns empty for whitespace-only text", () => {
      expect(parseShellValueText("   \n\t  ")).toEqual({ outcome: "empty" });
    });
  });

  describe("value outcome", () => {
    it("parses an integer", () => {
      expect(expectValueOutcome("42")).toBe(42);
    });

    it("parses a negative float", () => {
      expect(expectValueOutcome("-3.5")).toBe(-3.5);
    });

    it("parses a single-quoted string", () => {
      expect(expectValueOutcome("'text'")).toBe("text");
    });

    it("keeps a legitimate empty-string value distinguishable from the parser sentinel", () => {
      expect(expectValueOutcome("''")).toBe("");
    });

    it("parses null as a value", () => {
      expect(expectValueOutcome("null")).toBeNull();
    });

    it("parses a boolean", () => {
      expect(expectValueOutcome("true")).toBe(true);
    });

    it("parses a document literal", () => {
      expect(expectValueOutcome("{ a: 1 }")).toEqual({ a: 1 });
    });

    it("parses an empty document literal", () => {
      expect(expectValueOutcome("{}")).toEqual({});
    });

    it("parses an array literal", () => {
      expect(expectValueOutcome("[1, 2]")).toEqual([1, 2]);
    });

    it("parses an ObjectId shell call into a BSON ObjectId instance", () => {
      const value = expectValueOutcome(
        "ObjectId('507f1f77bcf86cd799439011')",
      ) as { _bsontype?: string; toHexString(): string };

      expect(value._bsontype).toBe("ObjectId");
      expect(value.toHexString()).toBe("507f1f77bcf86cd799439011");
    });

    it("parses an ISODate shell call into a JS Date", () => {
      const value = expectValueOutcome("ISODate('2024-01-01T00:00:00Z')");

      expect(value).toBeInstanceOf(Date);
      expect((value as Date).toISOString()).toBe("2024-01-01T00:00:00.000Z");
    });

    it("parses shell calls nested inside a document literal", () => {
      const value = expectValueOutcome(
        "{ _id: ObjectId('507f1f77bcf86cd799439011') }",
      ) as { _id: { toHexString(): string } };

      expect(value._id.toHexString()).toBe("507f1f77bcf86cd799439011");
    });

    it("survives a trailing line comment thanks to the wrapper newlines", () => {
      expect(expectValueOutcome("1 // trailing comment")).toBe(1);
    });
  });

  describe("syntax-error outcome", () => {
    it("reports an unclosed document literal with the parser message", () => {
      const parse = parseShellValueText("{ a: 1 ");

      expect(parse.outcome).toBe("syntax-error");
      expect(
        (parse as { outcome: "syntax-error"; message: string }).message,
      ).toContain("Unexpected token");
    });

    it("leaks the internal `{ value: (` wrapper into the error message", () => {
      const parse = parseShellValueText("{ a: 1 ");

      expect(
        (parse as { outcome: "syntax-error"; message: string }).message,
      ).toContain("{ value: (");
    });

    it("treats comment-only text as a syntax error, not as empty", () => {
      const parse = parseShellValueText("// only a comment");

      expect(parse.outcome).toBe("syntax-error");
    });
  });

  describe("unevaluable outcome", () => {
    it("rejects a bare identifier such as an unfilled collection placeholder", () => {
      expect(parseShellValueText("collection")).toEqual({
        outcome: "unevaluable",
      });
    });

    it("rejects an unknown function call", () => {
      expect(parseShellValueText("someFn()")).toEqual({
        outcome: "unevaluable",
      });
    });

    it("rejects a bare member expression", () => {
      expect(parseShellValueText("a.b")).toEqual({ outcome: "unevaluable" });
    });

    it("rejects text that smuggles an extra key past the wrapper", () => {
      expect(parseShellValueText("1), extra: (2")).toEqual({
        outcome: "unevaluable",
      });
    });

    it("lets a duplicate-`value`-key smuggle through, with the smuggled value winning", () => {
      // Quirk: "1), value: (2" wraps to { value: (1), value: (2) }, which has
      // a single "value" key, so the key-count guard does not catch it.
      expect(parseShellValueText("1), value: (2")).toEqual({
        outcome: "value",
        value: 2,
      });
    });
  });
});

describe("collectFieldSamples", () => {
  it("maps top-level fields to their values", () => {
    const samples = collectFieldSamples({ name: "Ada", age: 36 });

    expect(samples).toEqual(
      new Map<string, unknown>([
        ["name", "Ada"],
        ["age", 36],
      ]),
    );
  });

  it("recurses nested plain objects into dot paths and keeps the parent object as a sample too", () => {
    const samples = collectFieldSamples({ kpi: { windows_ncpu: 4 } });

    expect(samples).toEqual(
      new Map<string, unknown>([
        ["kpi", { windows_ncpu: 4 }],
        ["kpi.windows_ncpu", 4],
      ]),
    );
  });

  it("treats a $-wrapper object as a leaf, producing no child path", () => {
    const identifier = { $oid: "507f1f77bcf86cd799439011" };

    const samples = collectFieldSamples({ _id: identifier });

    expect(samples).toEqual(new Map<string, unknown>([["_id", identifier]]));
  });

  it("stores an array of scalars as the sample at its own path with no child paths", () => {
    const samples = collectFieldSamples({ tags: ["a", "b"] });

    expect(samples).toEqual(new Map<string, unknown>([["tags", ["a", "b"]]]));
  });

  it("lets array elements contribute their fields without an index segment", () => {
    const samples = collectFieldSamples({ items: [{ price: 5 }, { qty: 2 }] });

    expect(samples).toEqual(
      new Map<string, unknown>([
        ["items", [{ price: 5 }, { qty: 2 }]],
        ["items.price", 5],
        ["items.qty", 2],
      ]),
    );
  });

  it("keeps the first sample when a later document repeats a path (first-sample-wins)", () => {
    const samples = collectFieldSamples({ status: "first" });

    collectFieldSamples({ status: "second" }, "", samples);

    expect(samples.get("status")).toBe("first");
  });

  it("upgrades a null sample when a later document carries a real value", () => {
    const samples = collectFieldSamples({ status: null });

    collectFieldSamples({ status: "real" }, "", samples);

    expect(samples.get("status")).toBe("real");
  });

  it("upgrades a null sample even within one document, across array elements", () => {
    const samples = collectFieldSamples({ list: [{ x: null }, { x: 7 }] });

    expect(samples.get("list.x")).toBe(7);
  });

  it("still collects new child paths under a path whose sample is already taken", () => {
    const samples = collectFieldSamples({ meta: { first: 1 } });

    collectFieldSamples({ meta: { second: 2 } }, "", samples);

    expect(samples.get("meta")).toEqual({ first: 1 });
    expect(samples.get("meta.second")).toBe(2);
  });

  it("decides wrapper-vs-document by the first key only: $-key first means leaf despite extra keys", () => {
    const samples = collectFieldSamples({
      meta: { $oid: "abc", plain: 1 },
    });

    expect(samples).toEqual(
      new Map<string, unknown>([["meta", { $oid: "abc", plain: 1 }]]),
    );
  });

  it("decides wrapper-vs-document by the first key only: plain key first means recurse, even into a $ key", () => {
    const samples = collectFieldSamples({
      meta: { plain: 1, $oid: "abc" },
    });

    expect(samples).toEqual(
      new Map<string, unknown>([
        ["meta", { plain: 1, $oid: "abc" }],
        ["meta.plain", 1],
        ["meta.$oid", "abc"],
      ]),
    );
  });

  it("returns the very Map instance it was given, enabling accumulation", () => {
    const accumulator = new Map<string, unknown>();

    const result = collectFieldSamples({ a: 1 }, "", accumulator);

    expect(result).toBe(accumulator);
  });
});

describe("documentIdentityKey", () => {
  it("uses the hex string of an {$oid} _id", () => {
    const key = documentIdentityKey(
      { _id: { $oid: "507f1f77bcf86cd799439011" } },
      0,
    );

    expect(key).toBe("507f1f77bcf86cd799439011");
  });

  it("JSON-stringifies a numeric _id", () => {
    expect(documentIdentityKey({ _id: 42 }, 0)).toBe("42");
  });

  it("JSON-stringifies a string _id, keeping the surrounding quotes", () => {
    expect(documentIdentityKey({ _id: "user-1" }, 0)).toBe('"user-1"');
  });

  it("falls back to the stringified index when _id is missing", () => {
    expect(documentIdentityKey({ name: "no id" }, 3)).toBe("3");
  });

  it("passes a string fallback through unchanged", () => {
    expect(documentIdentityKey({}, "draft")).toBe("draft");
  });

  it('maps a null _id to "null" instead of using the fallback', () => {
    expect(documentIdentityKey({ _id: null as unknown as string }, 9)).toBe(
      "null",
    );
  });

  it("JSON-stringifies an {$oid} wrapper whose $oid is not a string", () => {
    const key = documentIdentityKey(
      { _id: { $oid: 123 } as unknown as string },
      0,
    );

    expect(key).toBe('{"$oid":123}');
  });

  it("JSON-stringifies a non-$oid wrapper _id such as {$date}", () => {
    const key = documentIdentityKey(
      { _id: { $date: "2024-01-01T00:00:00Z" } as unknown as string },
      0,
    );

    expect(key).toBe('{"$date":"2024-01-01T00:00:00Z"}');
  });
});
