export interface AggregationStageOperator {
  name: string;
  description: string;
  /** Editor text inserted when the operator is chosen for an untouched stage. */
  template: string;
}

/**
 * The stage operators offered in the stage picker and accepted by the
 * preview endpoint. Templates come in two flavors: runnable defaults where a
 * harmless value exists ($match previews immediately), and Compass-style bare
 * placeholders (`collection`, `field`) where only the user knows the real
 * reference — those parse as invalid on purpose, flagging the stage until
 * every placeholder is filled in.
 */
export const AGGREGATION_STAGE_OPERATORS: AggregationStageOperator[] = [
  {
    name: "$addFields",
    description: "Adds new fields to each document.",
    template: "{\n  \n}",
  },
  {
    name: "$bucket",
    description: "Groups documents into buckets by boundary values.",
    template:
      "{\n  groupBy: '$field',\n  boundaries: [0, 100],\n  default: 'other'\n}",
  },
  {
    name: "$bucketAuto",
    description: "Groups documents into a fixed number of even buckets.",
    template: "{\n  groupBy: '$field',\n  buckets: 5\n}",
  },
  {
    name: "$count",
    description: "Counts the documents, output under the given field name.",
    template: "'total'",
  },
  {
    name: "$densify",
    description: "Creates documents to fill gaps in a sequence.",
    template: "{\n  field: 'field',\n  range: {\n    step: 1,\n    bounds: 'full'\n  }\n}",
  },
  {
    name: "$facet",
    description: "Runs several sub-pipelines over the same input documents.",
    template: "{\n  facetName: [\n    { $match: {} }\n  ]\n}",
  },
  {
    name: "$fill",
    description: "Fills in missing or null field values.",
    template: "{\n  output: {\n    field: { value: 0 }\n  }\n}",
  },
  {
    name: "$geoNear",
    description: "Sorts documents by distance from a geospatial point.",
    template:
      "{\n  near: { type: 'Point', coordinates: [0, 0] },\n  distanceField: 'distance'\n}",
  },
  {
    name: "$graphLookup",
    description: "Recursively joins a collection to walk a graph.",
    template:
      "{\n  from: collection,\n  startWith: '$field',\n  connectFromField: 'field',\n  connectToField: 'field',\n  as: 'result'\n}",
  },
  {
    name: "$group",
    description: "Groups documents by an expression, with accumulators.",
    template: "{\n  _id: '$field'\n}",
  },
  {
    name: "$limit",
    description: "Passes only the first N documents through.",
    template: "10",
  },
  {
    name: "$lookup",
    description: "Joins documents from another collection.",
    template:
      "{\n  from: collection,\n  localField: field,\n  foreignField: field,\n  as: result\n}",
  },
  {
    name: "$match",
    description: "Filters documents, like a find query.",
    template: "{\n  \n}",
  },
  {
    name: "$merge",
    description: "Writes the results into another collection, merging.",
    template: "{\n  into: 'collectionName'\n}",
  },
  {
    name: "$out",
    description: "Writes the results into another collection, replacing it.",
    template: "'collectionName'",
  },
  {
    name: "$project",
    description: "Includes, excludes or computes fields.",
    template: "{\n  field: 1\n}",
  },
  {
    name: "$redact",
    description: "Prunes document content by an access expression.",
    template: "'$$KEEP'",
  },
  {
    name: "$replaceRoot",
    description: "Promotes an embedded document to the root.",
    template: "{\n  newRoot: '$$ROOT'\n}",
  },
  {
    name: "$replaceWith",
    description: "Replaces each document with an expression result.",
    template: "'$$ROOT'",
  },
  {
    name: "$sample",
    description: "Picks N random documents.",
    template: "{\n  size: 10\n}",
  },
  {
    name: "$set",
    description: "Adds or overwrites fields (alias of $addFields).",
    template: "{\n  \n}",
  },
  {
    name: "$skip",
    description: "Skips the first N documents.",
    template: "5",
  },
  {
    name: "$sort",
    description: "Orders documents: 1 ascending, -1 descending.",
    template: "{\n  field: -1\n}",
  },
  {
    name: "$sortByCount",
    description: "Groups by an expression and counts each group, sorted.",
    template: "'$field'",
  },
  {
    name: "$unionWith",
    description: "Appends documents from another collection.",
    template: "{\n  coll: collection,\n  pipeline: []\n}",
  },
  {
    name: "$unset",
    description: "Removes fields from each document.",
    template: "'field'",
  },
  {
    name: "$unwind",
    description: "Outputs one document per element of an array field.",
    template: "{\n  path: '$field',\n  preserveNullAndEmptyArrays: true\n}",
  },
];

const STAGE_OPERATOR_NAMES = new Set(
  AGGREGATION_STAGE_OPERATORS.map((operator) => operator.name),
);

/** Stages that write to another collection instead of returning documents. */
const WRITE_STAGE_OPERATOR_NAMES = new Set(["$out", "$merge"]);

export function isKnownStageOperator(operatorName: string): boolean {
  return STAGE_OPERATOR_NAMES.has(operatorName);
}

/** Write stages are listed for authoring, but previews never execute them. */
export function isWriteStageOperator(operatorName: string): boolean {
  return WRITE_STAGE_OPERATOR_NAMES.has(operatorName);
}

/** How many documents a stage preview samples. */
export const AGGREGATION_SAMPLE_SIZE = 10;
