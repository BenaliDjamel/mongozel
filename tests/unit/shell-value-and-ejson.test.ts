import { describe, expect, it } from "vitest";

import { parseShellValueText } from "#shared/utils/shell-value-text";
import {
  escapeShellNewlines,
  parseShellValue,
  parseValueDraft,
  unescapeShellNewlines,
  valueToShellText,
} from "~/utils/document-shell-text";
import {
  collectFieldSamples,
  displayEjsonJsonLeaf,
  displayEjsonValue,
  documentIdentityKey,
  followableObjectId,
  LONG_VALUE_LENGTH,
} from "~/utils/ejson";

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
    it.each([
      ["an integer", "42", 42],
      ["a negative float", "-3.5", -3.5],
      ["a single-quoted string", "'text'", "text"],
      // A legitimate empty string stays distinguishable from the parser's
      // empty-string "could not evaluate" sentinel.
      ["an empty string", "''", ""],
      ["null", "null", null],
      ["a boolean", "true", true],
      ["a document literal", "{ a: 1 }", { a: 1 }],
      ["an empty document literal", "{}", {}],
      ["an array literal", "[1, 2]", [1, 2]],
    ])("parses %s", (_label, text, value) => {
      expect(expectValueOutcome(text)).toEqual(value);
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

describe("followableObjectId", () => {
  const hex = "65f0a1b2c3d4e5f6a7b8c9d0";

  it("returns the hex of an ObjectId value anywhere but the root _id", () => {
    expect(followableObjectId("userId", { $oid: hex })).toBe(hex);
    expect(followableObjectId("owner._id", { $oid: hex })).toBe(hex);
    expect(followableObjectId("refs.0", { $oid: hex })).toBe(hex);
  });

  it("refuses the root _id — following it would lead back to its own document", () => {
    expect(followableObjectId("_id", { $oid: hex })).toBeUndefined();
  });

  it("refuses everything that is not an ObjectId wrapper", () => {
    expect(followableObjectId("name", hex)).toBeUndefined();
    expect(followableObjectId("when", { $date: "2026-01-01T00:00:00Z" })).toBeUndefined();
    expect(followableObjectId("meta", { oid: hex })).toBeUndefined();
    expect(followableObjectId("list", [{ $oid: hex }])).toBeUndefined();
    expect(followableObjectId("gone", null)).toBeUndefined();
    expect(followableObjectId("odd", { $oid: 42 })).toBeUndefined();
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

  it("uses the ISO text of a string {$date} wrapper _id", () => {
    const key = documentIdentityKey(
      { _id: { $date: "2024-01-01T00:00:00Z" } as unknown as string },
      0,
    );

    expect(key).toBe("2024-01-01T00:00:00Z");
  });

  it("JSON-stringifies a wrapper _id it has no scalar text for", () => {
    const key = documentIdentityKey(
      { _id: { $numberDecimal: "12.5" } as unknown as string },
      0,
    );

    expect(key).toBe('{"$numberDecimal":"12.5"}');
  });
});

describe("shell newline escapes", () => {
  it("shows an escaped newline as a real line break", () => {
    expect(unescapeShellNewlines("'first\\nsecond'")).toBe("'first\nsecond'");
  });

  it("leaves a literal backslash-then-n escaped", () => {
    expect(unescapeShellNewlines("'a\\\\nb'")).toBe("'a\\\\nb'");
  });

  it("keeps other escapes as they are", () => {
    expect(unescapeShellNewlines("'a\\tb\\'c'")).toBe("'a\\tb\\'c'");
  });

  it("tolerates a trailing backslash", () => {
    expect(unescapeShellNewlines("'a\\")).toBe("'a\\");
  });

  it("puts every line break back for the parser", () => {
    expect(escapeShellNewlines("'first\nsecond\n'")).toBe(
      "'first\\nsecond\\n'",
    );
  });

  it("round-trips a multi-line string through the editor's text", () => {
    const value = "first\nsecond\n\nfourth";

    const draft = unescapeShellNewlines(valueToShellText(value));

    expect(draft).toBe("'first\nsecond\n\nfourth'");
    expect(parseShellValue(escapeShellNewlines(draft))).toEqual({ value });
  });

  it("round-trips a string holding a literal backslash-n", () => {
    const value = "first\\nsecond";

    const draft = unescapeShellNewlines(valueToShellText(value));

    expect(parseShellValue(escapeShellNewlines(draft))).toEqual({ value });
  });

  it("accepts a line break typed into a draft", () => {
    expect(parseShellValue(escapeShellNewlines("'typed\nhere'"))).toEqual({
      value: "typed\nhere",
    });
  });
});

describe("parseValueDraft", () => {
  describe("shell syntax wins", () => {
    it("parses a quoted string", () => {
      expect(parseValueDraft("'archived'")).toEqual({ value: "archived" });
    });

    it("parses a number", () => {
      expect(parseValueDraft("42")).toEqual({ value: 42 });
    });

    it("parses a boolean", () => {
      expect(parseValueDraft("true")).toEqual({ value: true });
    });

    it("parses an ObjectId to its relaxed-EJSON form", () => {
      expect(parseValueDraft("ObjectId('64b0f0c2a1b2c3d4e5f60718')")).toEqual({
        value: { $oid: "64b0f0c2a1b2c3d4e5f60718" },
      });
    });

    it("parses a draft holding a typed line break", () => {
      expect(parseValueDraft("'typed\nhere'")).toEqual({
        value: "typed\nhere",
      });
    });
  });

  describe("plain text falls back to a String", () => {
    it("stages an unquoted word", () => {
      expect(parseValueDraft("archived")).toEqual({ value: "archived" });
    });

    it("stages unquoted prose with spaces", () => {
      expect(parseValueDraft("hello world")).toEqual({ value: "hello world" });
    });

    it("stages text holding an apostrophe", () => {
      expect(parseValueDraft("it's here")).toEqual({ value: "it's here" });
    });

    it("stages multi-line prose with its line breaks", () => {
      expect(parseValueDraft("first line\nsecond line")).toEqual({
        value: "first line\nsecond line",
      });
    });

    it("trims surrounding whitespace off the staged text", () => {
      expect(parseValueDraft("  padded  ")).toEqual({ value: "padded" });
    });

    it("stages a comma-grouped number as text rather than evaluating it", () => {
      expect(parseValueDraft("1,000")).toEqual({ value: "1,000" });
    });
  });

  describe("multi-line drafts parse raw first", () => {
    it.each([
      [
        "an object literal spread across lines",
        "{\n  status: 'active',\n  count: 2,\n}",
        { status: "active", count: 2 },
      ],
      ["an array literal spread across lines", "[\n  1,\n  2,\n]", [1, 2]],
      [
        "a shell call inside a multi-line object, to its relaxed-EJSON form",
        "{\n  _id: ObjectId('64b0f0c2a1b2c3d4e5f60718'),\n}",
        { _id: { $oid: "64b0f0c2a1b2c3d4e5f60718" } },
      ],
      [
        "a string holding a real line break, via the escaped retry",
        "'first\nsecond'",
        "first\nsecond",
      ],
      ["a single-line object literal, as before", "{ a: 1 }", { a: 1 }],
    ])("parses %s", (_label, draft, value) => {
      expect(parseValueDraft(draft)).toEqual({ value });
    });

    it.each([
      ["a broken multi-line object literal", "{\n  a: 1,"],
      ["a broken multi-line array literal", "[\n  1,"],
    ])("still refuses %s", (_label, draft) => {
      expect(parseValueDraft(draft)).toBeUndefined();
    });
  });

  describe("attempted-but-broken syntax stays invalid", () => {
    it.each([
      ["an empty draft", ""],
      ["a whitespace-only draft", "   "],
      ["an unterminated single-quoted string", "'unclosed"],
      ["an unterminated double-quoted string", '"unclosed'],
      ["a broken object literal", "{ a: "],
      ["a broken array literal", "[1, 2"],
      ["a broken ObjectId call", "ObjectId('64b0"],
      ["a broken ISODate call", "ISODate('2026"],
    ])("refuses %s", (_label, draft) => {
      expect(parseValueDraft(draft)).toBeUndefined();
    });
  });
});

describe("string display colors", () => {
  const longText = "x".repeat(LONG_VALUE_LENGTH);

  it("paints a short string with the token color", () => {
    expect(displayEjsonValue("hello").colorClass).toBe("text-doc-string");
  });

  it("tones a string past the long-value length down", () => {
    expect(displayEjsonValue(longText).colorClass).toBe(
      "text-doc-string-long",
    );
  });

  it("counts the quotes, so the color and the truncation agree", () => {
    // 119 characters — the quotes push the display text past the threshold.
    const borderline = "x".repeat(LONG_VALUE_LENGTH - 1);

    expect(displayEjsonValue(borderline).text.length).toBe(
      LONG_VALUE_LENGTH + 1,
    );
    expect(displayEjsonValue(borderline).colorClass).toBe(
      "text-doc-string-long",
    );
  });

  it("applies the same rule in the JSON view", () => {
    expect(displayEjsonJsonLeaf("hello").colorClass).toBe("text-doc-string");
    expect(displayEjsonJsonLeaf(longText).colorClass).toBe(
      "text-doc-string-long",
    );
  });

  it("leaves non-string values on their own colors", () => {
    expect(displayEjsonValue(42).colorClass).toBe("text-doc-number");
    expect(displayEjsonValue(true).colorClass).toBe("text-doc-boolean");
  });
});
