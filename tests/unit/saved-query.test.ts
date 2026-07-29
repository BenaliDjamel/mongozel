import { describe, expect, it } from "vitest";
import {
  isSavedQuery,
  migrateSavedQuery,
  savedQueryPreview,
  type SavedAggregation,
  type SavedFindQuery,
} from "~/utils/saved-query";

const findQuery: SavedFindQuery = {
  kind: "find",
  id: "1",
  name: "Active users",
  db: "shop",
  collection: "users",
  savedAt: "2026-07-29T10:00:00.000Z",
  text: "{ active: true }",
};

const aggregation: SavedAggregation = {
  kind: "aggregate",
  id: "2",
  name: "Orders per city",
  db: "shop",
  collection: "orders",
  savedAt: "2026-07-29T10:00:00.000Z",
  stages: [
    { operator: "$match", text: "{ paid: true }", enabled: true },
    { operator: "$group", text: "{ _id: '$city' }", enabled: false },
  ],
};

describe("isSavedQuery", () => {
  it("accepts both saved kinds", () => {
    expect(isSavedQuery(findQuery)).toBe(true);
    expect(isSavedQuery(aggregation)).toBe(true);
  });

  it("rejects entries with an unknown or missing kind", () => {
    expect(isSavedQuery({ ...findQuery, kind: "explain" })).toBe(false);
    expect(isSavedQuery({ ...findQuery, kind: undefined })).toBe(false);
  });

  it("rejects entries missing a shared field", () => {
    expect(isSavedQuery({ ...findQuery, name: undefined })).toBe(false);
    expect(isSavedQuery({ ...aggregation, savedAt: 0 })).toBe(false);
  });

  it("rejects a find query without filter text", () => {
    expect(isSavedQuery({ ...findQuery, text: undefined })).toBe(false);
  });

  it("rejects an aggregation whose stages are malformed", () => {
    expect(isSavedQuery({ ...aggregation, stages: {} })).toBe(false);
    expect(
      isSavedQuery({ ...aggregation, stages: [{ operator: "$match" }] }),
    ).toBe(false);
  });

  it("rejects non-objects", () => {
    expect(isSavedQuery(null)).toBe(false);
    expect(isSavedQuery("{ active: true }")).toBe(false);
  });
});

describe("migrateSavedQuery", () => {
  it("reads a stored entry without a kind as a find query", () => {
    const { kind: _kind, ...legacy } = findQuery;

    const migrated = migrateSavedQuery(legacy);

    expect(migrated).toEqual(findQuery);
    expect(isSavedQuery(migrated)).toBe(true);
  });

  it("leaves entries that already carry a kind untouched", () => {
    expect(migrateSavedQuery(aggregation)).toBe(aggregation);
  });

  it("passes non-objects through for the guard to drop", () => {
    expect(migrateSavedQuery(null)).toBe(null);
    expect(isSavedQuery(migrateSavedQuery(null))).toBe(false);
  });
});

describe("savedQueryPreview", () => {
  it("previews a find query with its filter text", () => {
    expect(savedQueryPreview(findQuery)).toBe("{ active: true }");
  });

  it("previews an aggregation with its stage operators in order", () => {
    expect(savedQueryPreview(aggregation)).toBe("$match → $group");
  });
});
