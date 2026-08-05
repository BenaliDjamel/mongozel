import { describe, it, expect } from "vitest";

import {
  collectCsvRow,
  createCsvColumns,
  csvHeaderLine,
  csvRowLine,
} from "~~/server/utils/csv";

/**
 * The same collect-then-render composition the export endpoint streams,
 * joined into one string so every expectation can pin the full output.
 */
function documentsToCsv(documents: Record<string, unknown>[]): string {
  const columns = createCsvColumns();
  const rows = documents.map((document) => collectCsvRow(document, columns));

  const lines = [csvHeaderLine(columns)];

  for (const row of rows) lines.push(csvRowLine(columns, row));

  return lines.join("\n");
}

// Characterization tests: these pin the CSV entry points' behavior exactly,
// quirks included, so a later refactor can be verified against it.
describe("csv entry points", () => {
  describe("basic shape", () => {
    it("returns an empty string for an empty document list", () => {
      expect(documentsToCsv([])).toBe("");
    });

    it("returns an empty header line plus one empty row for a single empty document", () => {
      expect(documentsToCsv([{}])).toBe("\n");
    });

    it("renders strings, numbers, and booleans as plain text and null as an empty cell", () => {
      const csv = documentsToCsv([{ name: "Ada", age: 36, active: true, score: null }]);

      expect(csv).toBe(["name,age,active,score", "Ada,36,true,"].join("\n"));
    });

    it("renders NaN and Infinity through String()", () => {
      const csv = documentsToCsv([{ ratio: NaN, growth: Infinity }]);

      expect(csv).toBe(["ratio,growth", "NaN,Infinity"].join("\n"));
    });
  });

  describe("flattening nested plain objects", () => {
    it("flattens a nested plain object into dot-path columns", () => {
      const csv = documentsToCsv([{ address: { city: "Lyon", zip: "69000" } }]);

      expect(csv).toBe(["address.city,address.zip", "Lyon,69000"].join("\n"));
    });

    it("flattens through multiple nesting levels", () => {
      const csv = documentsToCsv([{ profile: { contact: { email: "a@b.c" } } }]);

      expect(csv).toBe(["profile.contact.email", "a@b.c"].join("\n"));
    });

    it("keeps a scalar column and a nested dot-path column separate when documents disagree on shape", () => {
      const csv = documentsToCsv([{ value: 1 }, { value: { nested: 2 } }]);

      expect(csv).toBe(["value,value.nested", "1,", ",2"].join("\n"));
    });

    it("drops an empty nested object entirely: it produces no column and no cell", () => {
      const csv = documentsToCsv([{ shape: {}, kept: 1 }]);

      expect(csv).toBe(["kept", "1"].join("\n"));
    });

    it("collides a key containing a literal dot with the equivalent nested path, keeping one column whose cell is the later value", () => {
      const csv = documentsToCsv([{ "a.b": 1, a: { b: 2 } }]);

      expect(csv).toBe(["a.b", "2"].join("\n"));
    });
  });

  describe("column order and missing cells", () => {
    it("orders columns by first appearance across all documents", () => {
      const csv = documentsToCsv([
        { b: 1, a: 2 },
        { a: 3, c: 4, b: 5 },
      ]);

      expect(csv).toBe(["b,a,c", "1,2,", "5,3,4"].join("\n"));
    });

    it("renders an empty cell when a document is missing a column", () => {
      const csv = documentsToCsv([{ first: 1 }, { second: 2 }]);

      expect(csv).toBe(["first,second", "1,", ",2"].join("\n"));
    });

    it("creates a column for an explicitly undefined value and renders it as an empty cell", () => {
      const csv = documentsToCsv([{ ghost: undefined }]);

      expect(csv).toBe(["ghost", ""].join("\n"));
    });
  });

  describe("EJSON wrappers", () => {
    it("renders a $oid wrapper as its inner hex string", () => {
      const csv = documentsToCsv([{ _id: { $oid: "64a1f0c2e4b0a1b2c3d4e5f6" } }]);

      expect(csv).toBe(["_id", "64a1f0c2e4b0a1b2c3d4e5f6"].join("\n"));
    });

    it("renders a $date wrapper as its inner ISO string", () => {
      const csv = documentsToCsv([{ createdAt: { $date: "2024-05-01T12:00:00.000Z" } }]);

      expect(csv).toBe(["createdAt", "2024-05-01T12:00:00.000Z"].join("\n"));
    });

    it("falls back to JSON when $date holds a non-string payload (canonical $numberLong form)", () => {
      const csv = documentsToCsv([{ createdAt: { $date: { $numberLong: "1714564800000" } } }]);

      expect(csv).toBe(
        ["createdAt", '"{""$date"":{""$numberLong"":""1714564800000""}}"'].join("\n"),
      );
    });

    it("falls back to JSON when $oid holds a non-string payload", () => {
      const csv = documentsToCsv([{ _id: { $oid: 42 } }]);

      expect(csv).toBe(["_id", '"{""$oid"":42}"'].join("\n"));
    });

    it("renders other known $-wrappers as one JSON cell", () => {
      const csv = documentsToCsv([{ price: { $numberDecimal: "10.5" } }]);

      expect(csv).toBe(["price", '"{""$numberDecimal"":""10.5""}"'].join("\n"));
    });

    it("treats any object whose first key starts with $ as a wrapper, even an unknown one", () => {
      const csv = documentsToCsv([{ payload: { $custom: true, plain: 1 } }]);

      expect(csv).toBe(["payload", '"{""$custom"":true,""plain"":1}"'].join("\n"));
    });

    it("flattens an object whose first key does not start with $, so later $-keys become dot-path columns", () => {
      const csv = documentsToCsv([{ meta: { note: "x", $weird: 1 } }]);

      expect(csv).toBe(["meta.note,meta.$weird", "x,1"].join("\n"));
    });

    it("prefers $oid over $date when both are string-valued in the same wrapper", () => {
      const csv = documentsToCsv([{ id: { $oid: "abc", $date: "2020-01-01" } }]);

      expect(csv).toBe(["id", "abc"].join("\n"));
    });

    it("silently drops sibling keys of a string-valued $date wrapper", () => {
      const csv = documentsToCsv([{ when: { $date: "2020-01-01", extra: 1 } }]);

      expect(csv).toBe(["when", "2020-01-01"].join("\n"));
    });
  });

  describe("arrays", () => {
    it("renders an array of scalars as one JSON cell", () => {
      const csv = documentsToCsv([{ tags: ["a", "b"] }]);

      expect(csv).toBe(["tags", '"[""a"",""b""]"'].join("\n"));
    });

    it("renders an array of objects as one JSON cell without flattening its elements", () => {
      const csv = documentsToCsv([{ points: [{ x: 1 }, { x: 2 }] }]);

      expect(csv).toBe(["points", '"[{""x"":1},{""x"":2}]"'].join("\n"));
    });

    it("renders an empty array as unquoted []", () => {
      const csv = documentsToCsv([{ tags: [] }]);

      expect(csv).toBe(["tags", "[]"].join("\n"));
    });
  });

  describe("RFC 4180 escaping", () => {
    it("quotes a cell containing a comma", () => {
      const csv = documentsToCsv([{ note: "a,b" }]);

      expect(csv).toBe(["note", '"a,b"'].join("\n"));
    });

    it("quotes a cell containing a double quote and doubles the quote", () => {
      const csv = documentsToCsv([{ note: 'say "hi"' }]);

      expect(csv).toBe(["note", '"say ""hi"""'].join("\n"));
    });

    it("quotes a cell containing a newline", () => {
      const csv = documentsToCsv([{ note: "line1\nline2" }]);

      expect(csv).toBe(["note", '"line1\nline2"'].join("\n"));
    });

    it("quotes a cell containing a carriage return", () => {
      const csv = documentsToCsv([{ note: "line1\rline2" }]);

      expect(csv).toBe(["note", '"line1\rline2"'].join("\n"));
    });

    it("escapes header cells the same way as data cells", () => {
      const csv = documentsToCsv([{ "a,b": 1, 'q"k': 2, "l\nk": 3 }]);

      expect(csv).toBe(['"a,b","q""k","l\nk"', "1,2,3"].join("\n"));
    });
  });

  describe("formula-injection mitigation", () => {
    it("prefixes a string starting with = with an apostrophe", () => {
      const csv = documentsToCsv([{ link: '=HYPERLINK("http://evil.test","click")' }]);

      expect(csv).toBe(
        ["link", '"\'=HYPERLINK(""http://evil.test"",""click"")"'].join("\n"),
      );
    });

    it("prefixes strings starting with + - and @", () => {
      const csv = documentsToCsv([{ plus: "+1", minus: "-cmd", at: "@sum" }]);

      expect(csv).toBe(["plus,minus,at", "'+1,'-cmd,'@sum"].join("\n"));
    });

    it("leaves a negative number untouched while prefixing the same text stored as a string", () => {
      const csv = documentsToCsv([{ delta: -5, deltaText: "-5" }]);

      expect(csv).toBe(["delta,deltaText", "-5,'-5"].join("\n"));
    });

    it("leaves a string untouched when the trigger character is not in first position", () => {
      const csv = documentsToCsv([{ note: "a=b" }]);

      expect(csv).toBe(["note", "a=b"].join("\n"));
    });
  });
});
