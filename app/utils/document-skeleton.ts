import { ObjectId, UUID } from "bson";
import { queryFieldTypeOf } from "./query-shortcuts";
import type { QueryField } from "./query-shortcuts";

interface SkeletonNode {
  /** Dot path of this field, used to look up its sample. */
  path: string;
  children: Map<string, SkeletonNode>;
}

/**
 * Insertion skeleton from the collection's known fields: every field appears
 * with a type-appropriate empty value — strings '', numbers 0, booleans
 * false, arrays [], dates now, ObjectIds fresh — and nested objects expand
 * into their own known properties, so inserting is only setting values.
 * Fields seen under arrays describe elements, not the document, and stay
 * out (the array itself prefills as []).
 */
export function documentSkeleton(
  fields: QueryField[],
): Record<string, unknown> {
  const samplesByPath = new Map(
    fields.map((field) => [field.path, field.sample]),
  );
  const root: SkeletonNode = { path: "", children: new Map() };

  for (const field of fields) {
    // The dialog seeds a fresh _id itself, ahead of the skeleton.
    if (field.path === "_id" || field.path.startsWith("_id.")) continue;

    insertPath(root, field.path);
  }

  return emitObject(root, samplesByPath);
}

function insertPath(root: SkeletonNode, path: string) {
  let node = root;
  let walkedPath = "";

  for (const segment of path.split(".")) {
    walkedPath = walkedPath ? `${walkedPath}.${segment}` : segment;

    let child = node.children.get(segment);

    if (!child) {
      child = { path: walkedPath, children: new Map() };
      node.children.set(segment, child);
    }

    node = child;
  }
}

function emitObject(
  node: SkeletonNode,
  samplesByPath: Map<string, unknown>,
): Record<string, unknown> {
  const skeleton: Record<string, unknown> = {};

  for (const [name, child] of node.children) {
    skeleton[name] = emitValue(child, samplesByPath);
  }

  return skeleton;
}

function emitValue(
  node: SkeletonNode,
  samplesByPath: Map<string, unknown>,
): unknown {
  const sample = samplesByPath.get(node.path);

  if (queryFieldTypeOf(sample) === "object") {
    return node.children.size ? emitObject(node, samplesByPath) : {};
  }

  return defaultValueFor(sample);
}

/** Type-appropriate empty value for one leaf, from its sample. Fresh
 * ObjectId/UUID/now rather than empty constructors, which do not parse. */
function defaultValueFor(sample: unknown): unknown {
  switch (queryFieldTypeOf(sample)) {
    case "ObjectId":
      return new ObjectId();
    case "date":
      return new Date();
    case "UUID":
      return new UUID();
    case "string":
      return "";
    case "number":
      return 0;
    case "boolean":
      return false;
    case "array":
      return [];
    // null, binary, unknown — nothing sensible to prefill.
    default:
      return null;
  }
}
