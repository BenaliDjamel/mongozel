import { ObjectId } from "bson";
import { describe, expect, it } from "vitest";
import { aggregatePreviewSchema } from "#shared/api/schemas/aggregate";
import {
  deleteDocumentSchema,
  exportDocumentsSchema,
  findDocumentsSchema,
  updateManySchema,
} from "#shared/api/schemas/documents";

const TARGET = { uri: "mongodb://localhost:27017", db: "shop", collection: "orders" };

describe("findDocumentsSchema", () => {
  it("defaults skip to 0 and limit to 20", () => {
    const parsed = findDocumentsSchema.parse(TARGET);

    expect(parsed.skip).toBe(0);
    expect(parsed.limit).toBe(20);
  });

  it("clamps limit into [1, 500] and truncates fractions", () => {
    expect(findDocumentsSchema.parse({ ...TARGET, limit: 9999 }).limit).toBe(500);
    expect(findDocumentsSchema.parse({ ...TARGET, limit: 0 }).limit).toBe(1);
    expect(findDocumentsSchema.parse({ ...TARGET, limit: 25.9 }).limit).toBe(25);
    expect(findDocumentsSchema.parse({ ...TARGET, skip: -5 }).skip).toBe(0);
  });

  it("trims shell-text fields", () => {
    const parsed = findDocumentsSchema.parse({ ...TARGET, filter: "  { a: 1 }  " });

    expect(parsed.filter).toBe("{ a: 1 }");
  });

  it("rejects a non-mongodb uri and empty target names", () => {
    expect(findDocumentsSchema.safeParse({ ...TARGET, uri: "http://x" }).success).toBe(false);
    expect(findDocumentsSchema.safeParse({ ...TARGET, db: "" }).success).toBe(false);
    expect(findDocumentsSchema.safeParse({ ...TARGET, collection: "" }).success).toBe(false);
  });
});

describe("deleteDocumentSchema", () => {
  it("deserializes a relaxed-EJSON ObjectId id into its BSON value", () => {
    const hex = "65f0a1b2c3d4e5f6a7b8c9d0";
    const parsed = deleteDocumentSchema.parse({ ...TARGET, id: { $oid: hex } });

    expect(parsed.id).toBeInstanceOf(ObjectId);
    expect(String(parsed.id)).toBe(hex);
  });

  it("passes scalar ids through", () => {
    expect(deleteDocumentSchema.parse({ ...TARGET, id: 42 }).id).toBe(42);
  });

  it("requires the id with an action-specific message", () => {
    const result = deleteDocumentSchema.safeParse(TARGET);

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "Body must include the `id` of the document to delete.",
      );
    }
  });
});

describe("updateManySchema", () => {
  it("requires a non-empty update after trimming", () => {
    expect(updateManySchema.safeParse({ ...TARGET, update: "   " }).success).toBe(false);
    expect(updateManySchema.parse({ ...TARGET, update: " { $set: { a: 1 } } " }).update).toBe(
      "{ $set: { a: 1 } }",
    );
  });
});

describe("exportDocumentsSchema", () => {
  it("accepts only json or csv formats", () => {
    expect(exportDocumentsSchema.parse({ ...TARGET, format: "csv" }).format).toBe("csv");
    expect(exportDocumentsSchema.safeParse({ ...TARGET, format: "xml" }).success).toBe(false);
    expect(exportDocumentsSchema.safeParse(TARGET).success).toBe(false);
  });
});

describe("aggregatePreviewSchema", () => {
  it("parses stages into pipeline documents", () => {
    const parsed = aggregatePreviewSchema.parse({
      ...TARGET,
      stages: [{ operator: "$match", text: "{ qty: { $gt: 4 } }" }],
    });

    expect(parsed.stages).toEqual([{ $match: { qty: { $gt: 4 } } }]);
  });

  it("defaults and clamps the sample size", () => {
    const base = { ...TARGET, stages: [] };

    expect(aggregatePreviewSchema.parse(base).sampleSize).toBe(10);
    expect(aggregatePreviewSchema.parse({ ...base, sampleSize: 999 }).sampleSize).toBe(50);
    expect(aggregatePreviewSchema.parse({ ...base, sampleSize: 0 }).sampleSize).toBe(1);
  });

  it("rejects unknown operators, write stages, and unparseable values", () => {
    const stage = (operator: string, text: string) =>
      aggregatePreviewSchema.safeParse({ ...TARGET, stages: [{ operator, text }] });

    expect(stage("$frobnicate", "{}").success).toBe(false);
    expect(stage("$out", "'target'").success).toBe(false);
    expect(stage("$match", "   ").success).toBe(false);
    expect(stage("$match", "{ a: ").success).toBe(false);
    expect(stage("$lookup", "{ from: collection }").success).toBe(false);
  });
});
