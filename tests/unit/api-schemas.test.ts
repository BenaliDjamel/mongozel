import { ObjectId } from "bson";
import { describe, expect, it } from "vitest";
import { aggregatePreviewSchema } from "#shared/api/schemas/aggregate";
import { loginRequestSchema } from "#shared/api/schemas/auth";
import { disconnectSchema, testConnectionSchema } from "#shared/api/schemas/connection";
import { databasesRequestSchema } from "#shared/api/schemas/databases";
import {
  deleteDocumentSchema,
  exportDocumentsSchema,
  findDocumentsSchema,
  insertDocumentSchema,
  updateManySchema,
} from "#shared/api/schemas/documents";
import { createIndexSchema, dropIndexSchema } from "#shared/api/schemas/indexes";
import { locateIdSchema } from "#shared/api/schemas/locate-id";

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

  it("parses filter, projection and sort into documents during validation", () => {
    const hex = "65f0a1b2c3d4e5f6a7b8c9d0";
    const parsed = findDocumentsSchema.parse({
      ...TARGET,
      filter: `{ _id: ObjectId('${hex}'), qty: { $gt: 4 } }`,
      project: "{ name: 1 }",
      sort: "{ createdAt: -1 }",
    });

    expect(parsed.filter).toEqual({ _id: new ObjectId(hex), qty: { $gt: 4 } });
    expect(parsed.project).toEqual({ name: 1 });
    expect(parsed.sort).toEqual({ createdAt: -1 });
  });

  it("treats empty or omitted shell text as not provided", () => {
    const parsed = findDocumentsSchema.parse({ ...TARGET, filter: "   " });

    expect(parsed.filter).toBeUndefined();
    expect(parsed.project).toBeUndefined();
    expect(parsed.sort).toBeUndefined();
  });

  it("rejects malformed shell text with the parser's reason", () => {
    const result = findDocumentsSchema.safeParse({ ...TARGET, filter: "{ a: " });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["filter"]);
      expect(result.error.issues[0]?.message).toMatch(/^Invalid query filter: /);
    }
  });

  it("rejects shell text that is not an object", () => {
    const result = findDocumentsSchema.safeParse({ ...TARGET, sort: "42" });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("A sort must be an object.");
    }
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

describe("insertDocumentSchema", () => {
  it("parses the document text into real BSON values", () => {
    const hex = "65f0a1b2c3d4e5f6a7b8c9d0";
    const parsed = insertDocumentSchema.parse({
      ...TARGET,
      document: `{ _id: ObjectId('${hex}'), name: 'Ada' }`,
    });

    expect(parsed.document).toEqual({ _id: new ObjectId(hex), name: "Ada" });
  });

  it("requires a non-empty document and rejects malformed text", () => {
    const blank = insertDocumentSchema.safeParse({ ...TARGET, document: "   " });

    expect(blank.success).toBe(false);

    if (!blank.success) {
      expect(blank.error.issues[0]?.message).toBe(
        "Body must include the `document` to insert.",
      );
    }

    const malformed = insertDocumentSchema.safeParse({ ...TARGET, document: "{ a: " });

    expect(malformed.success).toBe(false);

    if (!malformed.success) {
      expect(malformed.error.issues[0]?.message).toMatch(/^Invalid document: /);
    }
  });
});

describe("updateManySchema", () => {
  it("parses the update and an optional filter into documents", () => {
    const parsed = updateManySchema.parse({
      ...TARGET,
      filter: "{ qty: { $lt: 10 } }",
      update: " { $set: { restocked: true } } ",
    });

    expect(parsed.filter).toEqual({ qty: { $lt: 10 } });
    expect(parsed.update).toEqual({ $set: { restocked: true } });
  });

  it("requires a non-empty update after trimming", () => {
    const result = updateManySchema.safeParse({ ...TARGET, update: "   " });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        "Body must include the `update` document.",
      );
    }
  });

  it("rejects updates that do not use atomic operators", () => {
    const atomicMessage =
      "The update must use atomic operators, e.g. { $set: { field: value } }.";

    for (const update of ["{ a: 1 }", "{}", "{ $set: { a: 1 }, b: 2 }"]) {
      const result = updateManySchema.safeParse({ ...TARGET, update });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(atomicMessage);
      }
    }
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

describe("createIndexSchema", () => {
  const FIELDS = [{ field: "email", type: "1" as const }];

  it("defaults unique and sparse to false", () => {
    const parsed = createIndexSchema.parse({ ...TARGET, fields: FIELDS });

    expect(parsed.unique).toBe(false);
    expect(parsed.sparse).toBe(false);
    expect(parsed.name).toBeUndefined();
    expect(parsed.expireAfterSeconds).toBeUndefined();
    expect(parsed.partialFilter).toBeUndefined();
  });

  it("requires at least one field with a non-empty name and a known type", () => {
    expect(createIndexSchema.safeParse({ ...TARGET, fields: [] }).success).toBe(false);
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: [{ field: "  ", type: "1" }] }).success,
    ).toBe(false);
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: [{ field: "a", type: "2d" }] }).success,
    ).toBe(false);
  });

  it("rejects a field used twice, comparing trimmed names", () => {
    const result = createIndexSchema.safeParse({
      ...TARGET,
      fields: [
        { field: "email", type: "1" },
        { field: " email ", type: "-1" },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("parses the partial filter text into a filter document", () => {
    const parsed = createIndexSchema.parse({
      ...TARGET,
      fields: FIELDS,
      partialFilter: "{ rating: { $gt: 5 } }",
    });

    expect(parsed.partialFilter).toEqual({ rating: { $gt: 5 } });
  });

  it("rejects a partial filter that is not an object", () => {
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: FIELDS, partialFilter: "42" }).success,
    ).toBe(false);
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: FIELDS, partialFilter: "{ a: " }).success,
    ).toBe(false);
  });

  it("clamps expireAfterSeconds to whole non-negative seconds", () => {
    const seconds = (value: number) =>
      createIndexSchema.parse({ ...TARGET, fields: FIELDS, expireAfterSeconds: value })
        .expireAfterSeconds;

    expect(seconds(3600.9)).toBe(3600);
    expect(seconds(-5)).toBe(0);
  });

  it("normalizes a blank custom name to undefined", () => {
    expect(createIndexSchema.parse({ ...TARGET, fields: FIELDS, name: "   " }).name).toBeUndefined();
    expect(createIndexSchema.parse({ ...TARGET, fields: FIELDS, name: " by_email " }).name).toBe(
      "by_email",
    );
  });
});

describe("dropIndexSchema", () => {
  it("accepts an ordinary index name, trimmed", () => {
    expect(dropIndexSchema.parse({ ...TARGET, name: " email_1 " }).name).toBe("email_1");
  });

  it("refuses the drop-everything sentinel and the _id index", () => {
    expect(dropIndexSchema.safeParse({ ...TARGET, name: "*" }).success).toBe(false);
    expect(dropIndexSchema.safeParse({ ...TARGET, name: "_id_" }).success).toBe(false);
    expect(dropIndexSchema.safeParse({ ...TARGET, name: "" }).success).toBe(false);
  });
});

describe("testConnectionSchema", () => {
  it("takes a connection string on its own, trimmed", () => {
    expect(testConnectionSchema.parse({ uri: `  ${TARGET.uri}  ` }).uri).toBe(TARGET.uri);
    expect(testConnectionSchema.parse({ uri: "mongodb+srv://user:pass@c0.example.net" }).uri).toBe(
      "mongodb+srv://user:pass@c0.example.net",
    );
  });

  it("rejects a string that is not a mongodb connection string", () => {
    expect(testConnectionSchema.safeParse({ uri: "http://localhost:27017" }).success).toBe(false);
    expect(testConnectionSchema.safeParse({ uri: "localhost:27017" }).success).toBe(false);
    expect(testConnectionSchema.safeParse({}).success).toBe(false);
  });
});

describe("disconnectSchema", () => {
  it("names the pool to close by its connection string, trimmed", () => {
    expect(disconnectSchema.parse({ uri: `  ${TARGET.uri}  ` }).uri).toBe(TARGET.uri);
  });

  it("rejects a body without a mongodb connection string", () => {
    expect(disconnectSchema.safeParse({ uri: "localhost:27017" }).success).toBe(false);
    expect(disconnectSchema.safeParse({}).success).toBe(false);
  });
});

describe("locateIdSchema", () => {
  const hex = "65f0a1b2c3d4e5f6a7b8c9d0";

  it("turns the hex text into a real ObjectId during validation", () => {
    const parsed = locateIdSchema.parse({
      uri: TARGET.uri,
      db: TARGET.db,
      objectId: `  ${hex}  `,
    });

    expect(parsed.objectId).toEqual(new ObjectId(hex));
  });

  it("accepts uppercase hex", () => {
    const parsed = locateIdSchema.parse({
      uri: TARGET.uri,
      db: TARGET.db,
      objectId: hex.toUpperCase(),
    });

    expect(parsed.objectId).toEqual(new ObjectId(hex));
  });

  it("rejects anything that is not 24 hex characters", () => {
    const base = { uri: TARGET.uri, db: TARGET.db };

    expect(locateIdSchema.safeParse({ ...base, objectId: hex.slice(1) }).success).toBe(false);
    expect(locateIdSchema.safeParse({ ...base, objectId: `${hex}ab` }).success).toBe(false);
    expect(locateIdSchema.safeParse({ ...base, objectId: `ObjectId('${hex}')` }).success).toBe(
      false,
    );
    expect(locateIdSchema.safeParse({ ...base }).success).toBe(false);
  });

  it("requires the target database", () => {
    expect(locateIdSchema.safeParse({ uri: TARGET.uri, objectId: hex }).success).toBe(false);
    expect(locateIdSchema.safeParse({ uri: TARGET.uri, db: "", objectId: hex }).success).toBe(
      false,
    );
  });
});

// The schemas are strict: an unknown key is a client bug (say, `projection`
// where the contract says `project`) that a stripping schema would silently
// swallow, applying defaults instead of surfacing the mistake.
describe("unknown request keys", () => {
  const FIELDS = [{ field: "email", type: "1" as const }];

  it("rejects an unknown key in every request-schema group", () => {
    expect(findDocumentsSchema.safeParse({ ...TARGET, projection: "{}" }).success).toBe(false);
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: FIELDS, background: true }).success,
    ).toBe(false);
    expect(
      aggregatePreviewSchema.safeParse({ ...TARGET, stages: [], allowDiskUse: true }).success,
    ).toBe(false);
    expect(
      databasesRequestSchema.safeParse({ uri: TARGET.uri, listAll: true }).success,
    ).toBe(false);
    expect(
      locateIdSchema.safeParse({
        uri: TARGET.uri,
        db: TARGET.db,
        objectId: "65f0a1b2c3d4e5f6a7b8c9d0",
        collection: TARGET.collection,
      }).success,
    ).toBe(false);
    expect(
      testConnectionSchema.safeParse({ uri: TARGET.uri, timeoutMs: 2000 }).success,
    ).toBe(false);
    expect(
      disconnectSchema.safeParse({ uri: TARGET.uri, force: true }).success,
    ).toBe(false);
    expect(
      loginRequestSchema.safeParse({ password: "secret", remember: true }).success,
    ).toBe(false);
  });

  it("rejects an unknown key inside nested stage and index-field objects", () => {
    const stageWithClientState = { operator: "$match", text: "{}", enabled: true };
    const fieldWithRowId = { field: "email", type: "1", id: 3 };

    expect(
      aggregatePreviewSchema.safeParse({ ...TARGET, stages: [stageWithClientState] }).success,
    ).toBe(false);
    expect(
      createIndexSchema.safeParse({ ...TARGET, fields: [fieldWithRowId] }).success,
    ).toBe(false);
  });
});
