import { describe, expect, it } from "vitest";
import {
  bsonTypeOf,
  ejsonScalarText,
  ejsonTypeName,
  isEjsonWrapperDocument,
} from "#shared/utils/ejson-introspect";

describe("bsonTypeOf", () => {
  it.each([
    [{ $oid: "64b0f0c2a1b2c3d4e5f60718" }, "$oid"],
    [{ $date: "2026-01-01T00:00:00Z" }, "$date"],
    [{ plain: 1, $oid: "x" }, undefined],
    [{ name: "plain document" }, undefined],
    [{}, undefined],
  ])("the FIRST key decides: %j -> %j", (value, wrapperKey) => {
    expect(bsonTypeOf(value)).toBe(wrapperKey);
  });
});

describe("isEjsonWrapperDocument", () => {
  it.each([
    [{ $date: "2026-01-01T00:00:00Z" }, true],
    [{ $oid: "x" }, true],
    [{ name: "plain" }, false],
    [{}, false],
    [[{ $oid: "x" }], false],
    [[], false],
    [null, false],
    ["$oid", false],
    [42, false],
  ])("%j -> %j", (value, isWrapper) => {
    expect(isEjsonWrapperDocument(value)).toBe(isWrapper);
  });
});

describe("ejsonScalarText", () => {
  it.each([
    [{ $oid: "64b0f0c2a1b2c3d4e5f60718" }, "64b0f0c2a1b2c3d4e5f60718"],
    [{ $date: "2026-01-01T00:00:00Z" }, "2026-01-01T00:00:00Z"],
    [{ $date: "when both are present", $oid: "the-oid-wins" }, "the-oid-wins"],
    [{ $oid: 123 }, undefined],
    [{ $date: { $numberLong: "-1" } }, undefined],
    [{ name: "plain" }, undefined],
    [[{ $oid: "x" }], undefined],
    [null, undefined],
    ["already text", undefined],
  ])("%j -> %j", (value, text) => {
    expect(ejsonScalarText(value)).toBe(text);
  });
});

describe("ejsonTypeName", () => {
  it.each([
    [null, "Null"],
    ["text", "String"],
    [4.2, "Number"],
    [true, "Boolean"],
    [[1, 2], "Array"],
    [{ name: "plain" }, "Object"],
    [{ $oid: "x" }, "ObjectId"],
    [{ $date: "2026-01-01T00:00:00Z" }, "Date"],
    [{ $numberLong: "9007199254740993" }, "Int64"],
    [{ $numberDecimal: "12.5" }, "Decimal128"],
    [{ $binary: { base64: "", subType: "00" } }, "Binary"],
    [{ $regularExpression: { pattern: "a", options: "" } }, "RegExp"],
    [{ $timestamp: { t: 0, i: 0 } }, "Timestamp"],
    [{ $unknownWrapper: 1 }, "BSON"],
    [undefined, "Unknown"],
  ])("%j -> %s", (value, typeName) => {
    expect(ejsonTypeName(value)).toBe(typeName);
  });
});
