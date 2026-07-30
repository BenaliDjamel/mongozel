import { describe, expect, it } from "vitest";
import { duplicateKeyFieldOf, fieldValueRangeIn } from "~/utils/duplicate-key";

describe("duplicateKeyFieldOf", () => {
  it.each([
    [
      "a bare key",
      'E11000 duplicate key error collection: app.users index: email_1 dup key: { email: "x@y.z" }',
      "email",
    ],
    [
      "a quoted key",
      'E11000 duplicate key error dup key: { "user.name": "ada" }',
      "user.name",
    ],
    [
      "a dotted bare key",
      'E11000 duplicate key error dup key: { user.name: "ada" }',
      "user.name",
    ],
    [
      "a $-containing key",
      "E11000 duplicate key error dup key: { $meta$field: 1 }",
      "$meta$field",
    ],
  ])("extracts %s", (_label, message, field) => {
    expect(duplicateKeyFieldOf(message)).toBe(field);
  });

  it("is undefined for a message without a dup key clause", () => {
    expect(duplicateKeyFieldOf("connection refused")).toBeUndefined();
    expect(duplicateKeyFieldOf("")).toBeUndefined();
  });
});

describe("fieldValueRangeIn", () => {
  function selectedText(text: string, field: string): string | undefined {
    const range = fieldValueRangeIn(text, field);

    return range && text.slice(range.start, range.end);
  }

  it("selects a double-quoted value whole, past inner commas and escaped quotes", () => {
    const text = '{ email: "x,\\"y\\"@z", name: \'Ada\' }';

    expect(selectedText(text, "email")).toBe('"x,\\"y\\"@z"');
  });

  it("selects a single-quoted value including its quotes", () => {
    expect(selectedText("{ name: 'Ada', age: 36 }", "name")).toBe("'Ada'");
  });

  it("runs an unterminated string to the end of the text", () => {
    const text = '{ email: "no closing quote';

    expect(selectedText(text, "email")).toBe('"no closing quote');
  });

  it.each([
    ["a comma", "{ count: 42, next: 1 }", "42"],
    ["a newline", "{\n  count: 42\n}", "42"],
    ["a closing brace, keeping the space before it", "{ count: 42 }", "42 "],
    ["the end of the text", "count: 42", "42"],
  ])("stops an unquoted value at %s", (_label, text, expected) => {
    expect(selectedText(text, "count")).toBe(expected);
  });

  it("escapes regex metacharacters in the field name", () => {
    expect(selectedText("{ 'a.b(c)': 10, x: 1 }", "a.b(c)")).toBe("10");
  });

  it("finds a field that is not the first in the document", () => {
    expect(selectedText("{ name: 'Ada', email: 'a@b.c' }", "email")).toBe(
      "'a@b.c'",
    );
  });

  it("is undefined when the field is absent", () => {
    expect(fieldValueRangeIn("{ name: 'Ada' }", "email")).toBeUndefined();
  });
});
