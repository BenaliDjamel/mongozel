/** What a saved entry replays: a find filter, or an aggregation pipeline. */
export type SavedQueryKind = "find" | "aggregate";

interface SavedQueryFields {
  id: string;
  name: string;
  db: string;
  collection: string;
  savedAt: string;
}

/** A filter saved from the query bar. */
export interface SavedFindQuery extends SavedQueryFields {
  kind: "find";
  /** Normalized shell-syntax filter text, as the query bar runs it. */
  text: string;
}

/** One stage of a saved pipeline; stages without an operator are not saved. */
export interface SavedAggregationStage {
  operator: string;
  /** Shell-syntax text of the operator's value. */
  text: string;
  /** Switched-off stages are saved too, so a pipeline reloads as it was left. */
  enabled: boolean;
}

/** A pipeline saved from the aggregations view. */
export interface SavedAggregation extends SavedQueryFields {
  kind: "aggregate";
  stages: SavedAggregationStage[];
}

export type SavedQuery = SavedFindQuery | SavedAggregation;

function hasSavedQueryFields(record: Record<string, unknown>): boolean {
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.db === "string" &&
    typeof record.collection === "string" &&
    typeof record.savedAt === "string"
  );
}

function isSavedAggregationStage(
  value: unknown,
): value is SavedAggregationStage {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return (
    typeof record.operator === "string" &&
    typeof record.text === "string" &&
    typeof record.enabled === "boolean"
  );
}

export function isSavedQuery(value: unknown): value is SavedQuery {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  if (!hasSavedQueryFields(record)) return false;

  if (record.kind === "find") return typeof record.text === "string";

  return (
    record.kind === "aggregate" &&
    Array.isArray(record.stages) &&
    record.stages.every(isSavedAggregationStage)
  );
}

/**
 * Entries stored before aggregations could be saved carry no `kind` — they
 * were all find filters. Everything else passes through untouched, for
 * `isSavedQuery` to accept or drop.
 */
export function migrateSavedQuery(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;

  const record = value as Record<string, unknown>;

  if ("kind" in record) return value;

  return { ...record, kind: "find" };
}

/** The one-line preview shown under a saved entry's name in the pickers. */
export function savedQueryPreview(query: SavedQuery): string {
  if (query.kind === "find") return query.text;

  return query.stages.map((stage) => stage.operator).join(" → ");
}
