import { describe, expect, it } from "vitest";
import { BSONRegExp, Decimal128, Double, Int32, Long, ObjectId } from "bson";

import { withStoredBsonTypes } from "~~/server/utils/bson-types";

describe("withStoredBsonTypes", () => {
  describe("equal relaxed text at the root returns the stored value wholesale", () => {
    it("returns the stored document by reference when nothing changed", () => {
      const storedDocument = {
        _id: new ObjectId("65f000000000000000000001"),
        count: Long.fromNumber(5),
        ratio: new Double(1.5),
        createdAt: new Date("2026-01-15T10:30:00.000Z"),
        profile: { age: new Int32(30), name: "Ann" },
        scores: [Long.fromNumber(1), Long.fromNumber(2)],
      };
      const parsedDocument = {
        _id: new ObjectId("65f000000000000000000001"),
        count: 5,
        ratio: 1.5,
        createdAt: new Date("2026-01-15T10:30:00.000Z"),
        profile: { age: 30, name: "Ann" },
        scores: [1, 2],
      };

      const result = withStoredBsonTypes(parsedDocument, storedDocument);

      expect(result).toBe(storedDocument);
    });

    it("returns the stored Long instance for an unchanged scalar root", () => {
      const storedValue = Long.fromNumber(5);

      const result = withStoredBsonTypes(5, storedValue);

      expect(result).toBe(storedValue);
      expect(Long.isLong(result)).toBe(true);
    });

    it("returns the stored array by reference when nothing changed", () => {
      const storedArray = [Long.fromNumber(1), Long.fromNumber(2)];

      const result = withStoredBsonTypes([1, 2], storedArray);

      expect(result).toBe(storedArray);
    });

    it("returns the stored Date instance for an unchanged Date root", () => {
      const storedDate = new Date("2026-01-15T10:30:00.000Z");
      const parsedDate = new Date("2026-01-15T10:30:00.000Z");

      const result = withStoredBsonTypes(parsedDate, storedDate);

      expect(result).toBe(storedDate);
      expect(result).not.toBe(parsedDate);
    });
  });

  describe("unchanged fields keep the stored BSON instance", () => {
    const unchangedPairs: [string, unknown, unknown][] = [
      ["Long", Long.fromNumber(5), 5],
      ["Int32", new Int32(5), 5],
      ["fractional Double", new Double(1.5), 1.5],
      ["integral Double against a parsed plain integer", new Double(5), 5],
      [
        "ObjectId against an equal parsed instance",
        new ObjectId("65f000000000000000000001"),
        new ObjectId("65f000000000000000000001"),
      ],
      [
        "Date against an equal parsed instance",
        new Date("2026-01-15T10:30:00.000Z"),
        new Date("2026-01-15T10:30:00.000Z"),
      ],
      [
        "BSONRegExp against a JS RegExp printing the same pattern and options",
        new BSONRegExp("^user-\\d+$", "i"),
        /^user-\d+$/i,
      ],
      [
        "nested subdocument, returned by reference",
        { age: new Int32(30), name: "Ann" },
        { age: 30, name: "Ann" },
      ],
    ];

    it.each(unchangedPairs)(
      "keeps the stored %s when only a sibling changed",
      (_label, storedValue, parsedValue) => {
        const storedDocument = { field: storedValue, edited: "old" };
        const parsedDocument = { field: parsedValue, edited: "new" };

        const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

        expect(result.field).toBe(storedValue);
        expect(result.edited).toBe("new");
      },
    );
  });

  describe("nested documents recurse", () => {
    it("grafts stored types per field inside a changed subdocument", () => {
      const storedAge = new Int32(30);
      const storedVersion = Long.fromNumber(1);
      const storedDocument = {
        profile: { age: storedAge, name: "Ann" },
        version: storedVersion,
      };
      const parsedDocument = {
        profile: { age: 30, name: "Bea" },
        version: 1,
      };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as {
        profile: Record<string, unknown>;
        version: unknown;
      };

      expect(result.profile.age).toBe(storedAge);
      expect(result.profile.name).toBe("Bea");
      expect(result.version).toBe(storedVersion);

      expect(result).not.toBe(parsedDocument);
      expect(result.profile).not.toBe(parsedDocument.profile);
    });
  });

  describe("changed values keep the parsed form", () => {
    it("replaces a stored Long with the parsed plain number", () => {
      const storedDocument = { count: Long.fromNumber(5) };
      const parsedDocument = { count: 6 };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.count).toBe(6);
      expect(typeof result.count).toBe("number");
    });

    it("replaces a stored string with the parsed string", () => {
      const storedDocument = { name: "old" };
      const parsedDocument = { name: "new" };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.name).toBe("new");
    });

    it("drops a field the parsed document no longer has and rebuilds the document", () => {
      const storedKept = new Int32(1);
      const storedDocument = { kept: storedKept, removed: Long.fromNumber(2) };
      const parsedDocument = { kept: 1 };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(Object.keys(result)).toEqual(["kept"]);
      expect(result.kept).toBe(storedKept);
      expect(result).not.toBe(parsedDocument);
    });
  });

  describe("renamed fields lose their stored type", () => {
    it("keeps the parsed plain number under the new name", () => {
      const storedDocument = { count: new Int32(5) };
      const parsedDocument = { total: 5 };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(Object.keys(result)).toEqual(["total"]);
      expect(result.total).toBe(5);
      expect(typeof result.total).toBe("number");
    });
  });

  describe("arrays compare index-wise", () => {
    it("keeps stored instances at matching indexes and parsed values for appended elements", () => {
      const storedFirst = Long.fromNumber(1);
      const storedSecond = Long.fromNumber(2);
      const appendedSubdocument = { quantity: 3 };
      const parsedArray = [1, 2, 3, appendedSubdocument];

      const result = withStoredBsonTypes(parsedArray, [storedFirst, storedSecond]) as unknown[];

      expect(result).toHaveLength(4);
      expect(result[0]).toBe(storedFirst);
      expect(result[1]).toBe(storedSecond);
      expect(result[2]).toBe(3);
      expect(result[3]).toBe(appendedSubdocument);
    });

    it("drops stored elements beyond the parsed length", () => {
      const storedFirst = Long.fromNumber(1);
      const storedArray = [storedFirst, Long.fromNumber(2)];

      const result = withStoredBsonTypes([1], storedArray) as unknown[];

      expect(result).toHaveLength(1);
      expect(result[0]).toBe(storedFirst);
    });

    it("loses stored types for reordered elements", () => {
      const storedArray = [Long.fromNumber(1), Long.fromNumber(2)];

      const result = withStoredBsonTypes([2, 1], storedArray) as unknown[];

      expect(result).toEqual([2, 1]);
      expect(typeof result[0]).toBe("number");
      expect(typeof result[1]).toBe("number");
    });

    it("recurses into subdocument elements at the same index", () => {
      const storedFirstElement = { quantity: Long.fromNumber(1) };
      const storedArray = [storedFirstElement, { quantity: Long.fromNumber(2) }];
      const parsedArray = [{ quantity: 1 }, { quantity: 99 }];

      const result = withStoredBsonTypes(parsedArray, storedArray) as Array<Record<string, unknown>>;

      expect(result[0]).toBe(storedFirstElement);
      expect(result[1]).toEqual({ quantity: 99 });
      expect(typeof result[1]?.quantity).toBe("number");
    });
  });

  describe("BSON scalar instances and Dates are leaves", () => {
    const changedLeaves: [string, unknown, unknown][] = [
      [
        "ObjectId",
        new ObjectId("65f000000000000000000001"),
        new ObjectId("65f000000000000000000002"),
      ],
      ["Long", Long.fromNumber(5), Long.fromNumber(7)],
      [
        "Date",
        new Date("2026-01-15T10:30:00.000Z"),
        new Date("2026-02-20T08:00:00.000Z"),
      ],
      ["RegExp", new BSONRegExp("old-pattern", "i"), /new-pattern/m],
    ];

    it.each(changedLeaves)(
      "returns a changed parsed %s instance untouched",
      (_label, storedValue, parsedInstance) => {
        const result = withStoredBsonTypes(
          { field: parsedInstance },
          { field: storedValue },
        ) as Record<string, unknown>;

        expect(result.field).toBe(parsedInstance);
      },
    );
  });

  describe("shape changes keep the parsed value", () => {
    it("keeps the parsed document when the stored value is an array", () => {
      const parsedDocument = { first: 1 };

      const result = withStoredBsonTypes(parsedDocument, [Long.fromNumber(1)]);

      expect(result).toBe(parsedDocument);
    });

    it("keeps the parsed array when the stored value is a document", () => {
      const parsedArray = [1, 2];

      const result = withStoredBsonTypes(parsedArray, { first: Long.fromNumber(1) });

      expect(result).toBe(parsedArray);
    });

    it("keeps the parsed scalar when the stored value is a document", () => {
      const result = withStoredBsonTypes(5, { count: Long.fromNumber(5) });

      expect(result).toBe(5);
    });
  });

  describe("values EJSON cannot stringify are treated as changed", () => {
    it("keeps a circular parsed value and discards the stored Long", () => {
      const circularValue: { label: string; self?: unknown } = { label: "loop" };
      circularValue.self = circularValue;

      const result = withStoredBsonTypes(circularValue, Long.fromNumber(5));

      expect(result).toBe(circularValue);
    });

    it("keeps a circular parsed field inside a document", () => {
      const circularValue: { label: string; self?: unknown } = { label: "loop" };
      circularValue.self = circularValue;
      const storedDocument = { name: "loop", payload: Long.fromNumber(5) };
      const parsedDocument = { name: "loop", payload: circularValue };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.payload).toBe(circularValue);
      expect(result.name).toBe("loop");
    });

    it("keeps a function parsed value and discards the stored Long", () => {
      const callbackValue = () => "unserializable";

      const result = withStoredBsonTypes(callbackValue, Long.fromNumber(5));

      expect(result).toBe(callbackValue);
    });
  });

  describe("relaxed-text quirks", () => {
    it("treats an unsafe Long as unchanged when the parsed number is its lossy double", () => {
      const storedUnsafeLong = Long.fromString("9007199254740993");

      const result = withStoredBsonTypes(9007199254740992, storedUnsafeLong);

      expect(result).toBe(storedUnsafeLong);
      expect(String(result)).toBe("9007199254740993");
    });

    it("treats numerically equal Decimal128 values with different text as changed", () => {
      const storedDecimal = Decimal128.fromString("5");
      const parsedDecimal = Decimal128.fromString("5.0");
      const storedDocument = { amount: storedDecimal };
      const parsedDocument = { amount: parsedDecimal };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.amount).toBe(parsedDecimal);
    });

    it("replaces a stored Decimal128 with a numerically equal parsed plain number", () => {
      const storedDocument = { amount: Decimal128.fromString("5") };
      const parsedDocument = { amount: 5 };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.amount).toBe(5);
      expect(typeof result.amount).toBe("number");
    });

    it("treats a parsed bigint as unchanged against an equal stored Long", () => {
      const storedLong = Long.fromNumber(5);

      const result = withStoredBsonTypes(5n, storedLong);

      expect(result).toBe(storedLong);
    });

    it("treats parsed undefined as unchanged against stored null", () => {
      const result = withStoredBsonTypes(undefined, null);

      expect(result).toBeNull();
    });

    it("recurses into a stored document with a null prototype", () => {
      const storedLong = Long.fromNumber(5);
      const storedDocument = Object.assign(Object.create(null), {
        count: storedLong,
        edited: "old",
      }) as Record<string, unknown>;
      const parsedDocument = { count: 5, edited: "new" };

      const result = withStoredBsonTypes(parsedDocument, storedDocument) as Record<string, unknown>;

      expect(result.count).toBe(storedLong);
      expect(result.edited).toBe("new");
    });
  });
});
