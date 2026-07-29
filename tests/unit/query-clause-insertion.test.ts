import { describe, expect, it } from "vitest";
import {
  insertQueryClause,
  insertQueryValueClause,
  type QueryClauseInsertion,
} from "~/utils/query-clause-insertion";
import { queryFieldTypeOf } from "~/utils/query-fields";

function selectedText(insertion: QueryClauseInsertion): string {
  return insertion.query.slice(
    insertion.selectionStart,
    insertion.selectionEnd,
  );
}

describe("insertQueryClause", () => {
  describe("into empty or blank text", () => {
    it("emits a bare clause without braces for an empty query", () => {
      const result = insertQueryClause("", { path: "name", sample: "Ada" });

      expect(result).toEqual({
        query: 'name: ""',
        selectionStart: 7,
        selectionEnd: 7,
      });
    });

    it("treats a whitespace-only query as empty", () => {
      const result = insertQueryClause("   ", { path: "name", sample: "Ada" });

      expect(result).toEqual({
        query: 'name: ""',
        selectionStart: 7,
        selectionEnd: 7,
      });
    });
  });

  describe("into an empty object {}", () => {
    it("opens the braces with single spaces around the clause", () => {
      const result = insertQueryClause("{}", { path: "count", sample: 42 });

      expect(result).toEqual({
        query: "{ count: 0 }",
        selectionStart: 9,
        selectionEnd: 10,
      });
      expect(selectedText(result)).toBe("0");
    });

    it("parks a collapsed caret between the empty quotes of a string value", () => {
      const result = insertQueryClause("{}", { path: "name", sample: "Ada" });

      expect(result).toEqual({
        query: '{ name: "" }',
        selectionStart: 9,
        selectionEnd: 9,
      });
    });

    it("selects the whole boolean placeholder so typing replaces it", () => {
      const result = insertQueryClause("{}", { path: "active", sample: true });

      expect(result).toEqual({
        query: "{ active: true }",
        selectionStart: 10,
        selectionEnd: 14,
      });
      expect(selectedText(result)).toBe("true");
    });

    it("selects the whole null placeholder", () => {
      const result = insertQueryClause("{}", { path: "deletedAt", sample: null });

      expect(result).toEqual({
        query: "{ deletedAt: null }",
        selectionStart: 13,
        selectionEnd: 17,
      });
      expect(selectedText(result)).toBe("null");
    });
  });

  describe("into an object with existing clauses", () => {
    it("joins with a comma and a space before the new clause", () => {
      const result = insertQueryClause("{ a: 1 }", {
        path: "name",
        sample: "Ada",
      });

      expect(result).toEqual({
        query: '{ a: 1, name: "" }',
        selectionStart: 15,
        selectionEnd: 15,
      });
    });

    it("appends on the last clause line of a multiline query, keeping the newline before the brace", () => {
      const result = insertQueryClause("{\n  a: 1\n}", {
        path: "name",
        sample: "Ada",
      });

      expect(result).toEqual({
        query: '{\n  a: 1, name: ""\n}',
        selectionStart: 17,
        selectionEnd: 17,
      });
    });
  });

  describe("whitespace around the closing brace", () => {
    it("keeps trailing whitespace after the closing brace", () => {
      const result = insertQueryClause("{ a: 1 }\n  ", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{ a: 1, name: "" }\n  ');
    });

    it("keeps multiple spaces before the closing brace as they were", () => {
      const result = insertQueryClause("{ a: 1    }", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{ a: 1, name: ""    }');
    });

    it("adds a space before the brace only when the brace had none", () => {
      const result = insertQueryClause("{a: 1}", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{a: 1, name: "" }');
    });

    it("keeps trailing whitespace of an empty object after the added space", () => {
      const result = insertQueryClause("{}  ", { path: "a", sample: 1 });

      expect(result.query).toBe("{ a: 0 }  ");
    });
  });

  describe("text not ending in a closing brace", () => {
    it("appends after an unclosed object without closing it", () => {
      const result = insertQueryClause("{ a: 1", { path: "name", sample: "Ada" });

      expect(result).toEqual({
        query: '{ a: 1, name: ""',
        selectionStart: 15,
        selectionEnd: 15,
      });
    });

    it("trims trailing whitespace of an unclosed query before appending", () => {
      const result = insertQueryClause("{ a: 1   ", { path: "b", sample: 2 });

      expect(result.query).toBe("{ a: 1, b: 0");
    });

    it("appends to arbitrary braceless text with a comma", () => {
      const result = insertQueryClause("abc", { path: "name", sample: "Ada" });

      expect(result.query).toBe('abc, name: ""');
    });

    it("appends after everything when non-whitespace follows the last brace", () => {
      const result = insertQueryClause("{ a: 1 } tail", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{ a: 1 } tail, name: ""');
    });

    it("continues a lone opening brace with a single space", () => {
      const result = insertQueryClause("{", { path: "name", sample: "Ada" });

      expect(result.query).toBe('{ name: ""');
    });
  });

  describe("nested braces", () => {
    it("splits before the last closing brace, after a nested object", () => {
      const result = insertQueryClause("{ a: { b: 1 } }", {
        path: "name",
        sample: "Ada",
      });

      expect(result).toEqual({
        query: '{ a: { b: 1 }, name: "" }',
        selectionStart: 22,
        selectionEnd: 22,
      });
    });

    it("inserts a space before the root brace of a compact nested object", () => {
      const result = insertQueryClause("{a:{b:1}}", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{a:{b:1}, name: "" }');
    });
  });

  describe("existing trailing commas", () => {
    it("reuses a trailing comma, adding only a space", () => {
      const result = insertQueryClause("{ a: 1, }", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{ a: 1, name: "" }');
    });

    it("reuses a trailing comma glued to the closing brace", () => {
      const result = insertQueryClause("{ a: 1,}", {
        path: "name",
        sample: "Ada",
      });

      expect(result.query).toBe('{ a: 1, name: "" }');
    });
  });

  describe("lone closing brace", () => {
    it("prepends the bare clause before a lone closing brace", () => {
      const result = insertQueryClause("}", { path: "name", sample: "Ada" });

      expect(result).toEqual({
        query: 'name: "" }',
        selectionStart: 7,
        selectionEnd: 7,
      });
    });

    it("keeps leading whitespace of a whitespace-then-brace query in the tail", () => {
      const result = insertQueryClause("  }", { path: "a", sample: 1 });

      expect(result.query).toBe("a: 0  }");
    });
  });

  describe("field key quoting", () => {
    it("quotes a dotted path and offsets the selection by the quotes", () => {
      const result = insertQueryClause("", { path: "user.name", sample: "Ada" });

      expect(result).toEqual({
        query: '"user.name": ""',
        selectionStart: 14,
        selectionEnd: 14,
      });
    });

    it("quotes a path with a hyphen", () => {
      const result = insertQueryClause("{}", { path: "field-name", sample: 1 });

      expect(result.query).toBe('{ "field-name": 0 }');
    });

    it("quotes a path starting with a digit", () => {
      const result = insertQueryClause("{}", { path: "0field", sample: 1 });

      expect(result.query).toBe('{ "0field": 0 }');
    });

    it("keeps $-prefixed and underscore identifiers bare", () => {
      expect(insertQueryClause("{}", { path: "$or", sample: 1 }).query).toBe(
        "{ $or: 0 }",
      );
      expect(insertQueryClause("{}", { path: "_id", sample: 1 }).query).toBe(
        "{ _id: 0 }",
      );
    });
  });

  describe("value templates by sample type", () => {
    it("uses ObjectId('') with the caret between the quotes", () => {
      const result = insertQueryClause("", {
        path: "_id",
        sample: { $oid: "652f8aab8e1b2c3d4e5f6a7b" },
      });

      expect(result).toEqual({
        query: "_id: ObjectId('')",
        selectionStart: 15,
        selectionEnd: 15,
      });
    });

    it("uses ISODate('') for dates with the caret between the quotes", () => {
      const result = insertQueryClause("", {
        path: "createdAt",
        sample: { $date: "2024-01-01T00:00:00Z" },
      });

      expect(result).toEqual({
        query: "createdAt: ISODate('')",
        selectionStart: 20,
        selectionEnd: 20,
      });
    });

    it("uses UUID('') for binary subtype 04", () => {
      const result = insertQueryClause("", {
        path: "token",
        sample: { $binary: { base64: "AA==", subType: "04" } },
      });

      expect(result).toEqual({
        query: "token: UUID('')",
        selectionStart: 13,
        selectionEnd: 13,
      });
    });

    it("falls back to an empty string for other binary subtypes", () => {
      const result = insertQueryClause("", {
        path: "blob",
        sample: { $binary: { base64: "AA==", subType: "00" } },
      });

      expect(result.query).toBe('blob: ""');
    });

    it("uses the 0 placeholder for $numberLong and $numberDecimal", () => {
      expect(
        insertQueryClause("", { path: "big", sample: { $numberLong: "9" } })
          .query,
      ).toBe("big: 0");
      expect(
        insertQueryClause("", {
          path: "price",
          sample: { $numberDecimal: "1.5" },
        }).query,
      ).toBe("price: 0");
    });

    it("uses {} with the caret inside for a plain object sample", () => {
      const result = insertQueryClause("", {
        path: "address",
        sample: { city: "Paris" },
      });

      expect(result).toEqual({
        query: "address: {}",
        selectionStart: 10,
        selectionEnd: 10,
      });
    });

    it("falls back to an empty string for an unrecognized $-wrapper", () => {
      const result = insertQueryClause("", {
        path: "ts",
        sample: { $timestamp: { t: 1, i: 1 } },
      });

      expect(result.query).toBe('ts: ""');
    });
  });

  describe("array samples", () => {
    it("wraps a string element in { $in: [...] } with the caret in the quotes", () => {
      const result = insertQueryClause("", {
        path: "tags",
        sample: ["red", "blue"],
      });

      expect(result).toEqual({
        query: 'tags: { $in: [""] }',
        selectionStart: 15,
        selectionEnd: 15,
      });
    });

    it("selects the numeric placeholder inside $in for number elements", () => {
      const result = insertQueryClause("", { path: "scores", sample: [1, 2] });

      expect(result).toEqual({
        query: "scores: { $in: [0] }",
        selectionStart: 16,
        selectionEnd: 17,
      });
      expect(selectedText(result)).toBe("0");
    });

    it("uses the ObjectId template inside $in for ObjectId elements", () => {
      const result = insertQueryClause("", {
        path: "ids",
        sample: [{ $oid: "652f8aab8e1b2c3d4e5f6a7b" }],
      });

      expect(result).toEqual({
        query: "ids: { $in: [ObjectId('')] }",
        selectionStart: 23,
        selectionEnd: 23,
      });
    });

    it("treats an empty array element as unknown, yielding an empty string", () => {
      const result = insertQueryClause("", { path: "tags", sample: [] });

      expect(result).toEqual({
        query: 'tags: { $in: [""] }',
        selectionStart: 15,
        selectionEnd: 15,
      });
    });

    it("does not recurse into array-of-array elements — they get an empty string", () => {
      const result = insertQueryClause("", {
        path: "matrix",
        sample: [[1, 2]],
      });

      expect(result.query).toBe('matrix: { $in: [""] }');
    });
  });
});

describe("insertQueryValueClause", () => {
  it("emits a bare clause without braces for an empty query", () => {
    expect(insertQueryValueClause("", "status", '"active"')).toBe(
      'status: "active"',
    );
  });

  it("opens an empty object around the clause", () => {
    expect(insertQueryValueClause("{}", "status", '"active"')).toBe(
      '{ status: "active" }',
    );
  });

  it("joins an existing clause with a comma and a space", () => {
    expect(insertQueryValueClause("{ a: 1 }", "status", '"active"')).toBe(
      '{ a: 1, status: "active" }',
    );
  });

  it("quotes a dotted path", () => {
    expect(insertQueryValueClause("{}", "user.name", '"Ada"')).toBe(
      '{ "user.name": "Ada" }',
    );
  });

  it("appends without closing when the query has no closing brace", () => {
    expect(insertQueryValueClause("{ a: 1", "b", "2")).toBe("{ a: 1, b: 2");
  });

  it("keeps trailing whitespace after the closing brace", () => {
    expect(insertQueryValueClause("{ a: 1 }\n", "b", "2")).toBe(
      "{ a: 1, b: 2 }\n",
    );
  });

  it("reuses an existing trailing comma", () => {
    expect(insertQueryValueClause("{ a: 1, }", "b", "2")).toBe(
      "{ a: 1, b: 2 }",
    );
  });

  it("splits before the last closing brace of nested objects", () => {
    expect(insertQueryValueClause("{ a: { b: 1 } }", "c", "3")).toBe(
      "{ a: { b: 1 }, c: 3 }",
    );
  });

  it("inserts the value text verbatim, even when it is not valid shell syntax", () => {
    expect(insertQueryValueClause("{}", "raw", "not } balanced")).toBe(
      "{ raw: not } balanced }",
    );
  });
});

describe("queryFieldTypeOf", () => {
  it("classifies primitives", () => {
    expect(queryFieldTypeOf("Ada")).toBe("string");
    expect(queryFieldTypeOf(42)).toBe("number");
    expect(queryFieldTypeOf(true)).toBe("boolean");
    expect(queryFieldTypeOf(null)).toBe("null");
    expect(queryFieldTypeOf([1, 2])).toBe("array");
    expect(queryFieldTypeOf(undefined)).toBe("unknown");
  });

  it("classifies BSON wrapper objects by their first $-key", () => {
    expect(queryFieldTypeOf({ $oid: "652f" })).toBe("ObjectId");
    expect(queryFieldTypeOf({ $date: "2024-01-01" })).toBe("date");
    expect(queryFieldTypeOf({ $numberLong: "9" })).toBe("number");
    expect(queryFieldTypeOf({ $numberDecimal: "1.5" })).toBe("number");
    expect(queryFieldTypeOf({ $timestamp: { t: 1, i: 1 } })).toBe("unknown");
  });

  it("splits binary between UUID (subtype 04) and generic binary", () => {
    expect(
      queryFieldTypeOf({ $binary: { base64: "AA==", subType: "04" } }),
    ).toBe("UUID");
    expect(
      queryFieldTypeOf({ $binary: { base64: "AA==", subType: "00" } }),
    ).toBe("binary");
    expect(queryFieldTypeOf({ $binary: {} })).toBe("binary");
  });

  it("classifies a plain object without $-keys as object", () => {
    expect(queryFieldTypeOf({ city: "Paris" })).toBe("object");
    expect(queryFieldTypeOf({})).toBe("object");
  });
});
