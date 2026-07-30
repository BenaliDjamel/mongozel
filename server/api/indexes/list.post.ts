import { EJSON, Long } from "bson";
import type { Collection, Document } from "mongodb";
import { listIndexesSchema } from "#shared/api/schemas/indexes";
import type { IndexInfo, IndexKeyPart, IndexUsage } from "#shared/api/types";

export default defineMongoHandler({
  schema: listIndexesSchema,
  failure: "Could not list the indexes.",
  run: async ({ client, body }): Promise<IndexInfo[]> => {
    const collection = client.db(body.db).collection(body.collection);

    // Usage and size are enrichments with weaker availability than the list
    // itself — $indexStats and $collStats can be denied to restricted users —
    // so their failure degrades to missing columns, never to a failed list.
    const [specifications, usageByName, sizeByName] = await Promise.all([
      collection.listIndexes().toArray(),
      readIndexUsage(collection),
      readIndexSizes(collection),
    ]);

    return specifications.map((specification) =>
      toIndexInfo(specification, usageByName, sizeByName),
    );
  },
});

function toIndexInfo(
  specification: Document,
  usageByName: Map<string, IndexUsage> | undefined,
  sizeByName: Map<string, number> | undefined,
): IndexInfo {
  const name = String(specification.name);

  return {
    name,
    keyParts: keyPartsOf(specification),
    unique: specification.unique === true,
    sparse: specification.sparse === true,
    hidden: specification.hidden === true,
    expireAfterSeconds:
      typeof specification.expireAfterSeconds === "number"
        ? specification.expireAfterSeconds
        : undefined,
    partialFilterText: specification.partialFilterExpression
      ? EJSON.stringify(specification.partialFilterExpression, { relaxed: true })
      : undefined,
    sizeBytes: sizeByName?.get(name),
    usage: usageByName?.get(name),
  };
}

/**
 * The key as its author wrote it. Text indexes need unfolding: listIndexes
 * reports their internal { _fts: "text", _ftsx: 1 } key and carries the real
 * fields in `weights` instead.
 */
function keyPartsOf(specification: Document): IndexKeyPart[] {
  const key: Record<string, unknown> = specification.key ?? {};
  const parts: IndexKeyPart[] = [];

  for (const [field, value] of Object.entries(key)) {
    if (field === "_fts") {
      const weightedFields = Object.keys(specification.weights ?? {});

      parts.push(
        ...weightedFields.map((weighted) => ({ field: weighted, value: "text" })),
      );
      continue;
    }

    if (field === "_ftsx") continue;

    parts.push({
      field,
      value:
        typeof value === "number" || typeof value === "string"
          ? value
          : String(value),
    });
  }

  return parts;
}

/**
 * Access counters per index name via $indexStats. Sharded clusters report
 * one entry per shard: operations add up, the counter window starts at the
 * oldest shard's reset. Undefined means "unknown", not "unused" — the stage
 * is denied to restricted users and unsupported on views.
 */
async function readIndexUsage(
  collection: Collection,
): Promise<Map<string, IndexUsage> | undefined> {
  try {
    const entries = await collection.aggregate([{ $indexStats: {} }]).toArray();

    const usageByName = new Map<string, IndexUsage>();

    for (const entry of entries) {
      const name = String(entry.name);
      const accesses = entry.accesses as
        | { ops?: unknown; since?: unknown }
        | undefined;
      const since =
        accesses?.since instanceof Date ? accesses.since.toISOString() : undefined;

      const merged = usageByName.get(name);

      usageByName.set(name, {
        operations: (merged?.operations ?? 0) + operationCount(accesses?.ops),
        since: earlierIsoTimestamp(merged?.since, since),
      });
    }

    return usageByName;
  } catch {
    return undefined;
  }
}

/** $indexStats counts are int64: plain numbers when they fit, Long beyond. */
function operationCount(value: unknown): number {
  if (typeof value === "number") return value;

  if (value instanceof Long) return value.toNumber();

  return 0;
}

/** ISO-8601 UTC timestamps order lexicographically, so min is comparison. */
function earlierIsoTimestamp(
  a: string | undefined,
  b: string | undefined,
): string | undefined {
  if (!a) return b;
  if (!b) return a;

  return a < b ? a : b;
}

/**
 * On-disk bytes per index name via $collStats — one entry per shard, sizes
 * add up. Undefined when storage stats are withheld (permissions, views).
 */
async function readIndexSizes(
  collection: Collection,
): Promise<Map<string, number> | undefined> {
  try {
    const entries = await collection
      .aggregate([{ $collStats: { storageStats: {} } }])
      .toArray();

    const sizeByName = new Map<string, number>();

    for (const entry of entries) {
      const indexSizes = (
        entry.storageStats as { indexSizes?: Record<string, unknown> } | undefined
      )?.indexSizes;

      for (const [name, size] of Object.entries(indexSizes ?? {})) {
        if (typeof size !== "number") continue;

        sizeByName.set(name, (sizeByName.get(name) ?? 0) + size);
      }
    }

    return sizeByName;
  } catch {
    return undefined;
  }
}
