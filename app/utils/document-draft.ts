import { isExpandableEjson } from "./ejson";
import { resolveFieldPath } from "./field-path";

/**
 * Edit operations over a relaxed-EJSON document draft. Every operation
 * returns a new root document — containers along the touched path are
 * shallow-copied, untouched siblings are shared — so a reactive draft ref
 * can simply be replaced. Container paths use the trees' dot notation;
 * "" addresses the document root.
 */

type DraftContainer = Record<string, unknown> | unknown[];

function containerAtPath(
  root: Record<string, unknown>,
  containerPath: string,
): DraftContainer | undefined {
  const value =
    containerPath === "" ? root : resolveFieldPath(root, containerPath);

  return isExpandableEjson(value) ? (value as DraftContainer) : undefined;
}

function withContainerAtPath(
  root: Record<string, unknown>,
  containerPath: string,
  update: (container: DraftContainer) => DraftContainer,
): Record<string, unknown> {
  const segments = containerPath === "" ? [] : containerPath.split(".");

  return replaceAlongPath(root, segments, 0, update) as Record<string, unknown>;
}

function replaceAlongPath(
  node: unknown,
  segments: string[],
  index: number,
  update: (container: DraftContainer) => DraftContainer,
): unknown {
  if (index === segments.length) return update(node as DraftContainer);

  const segment = segments[index]!;

  if (Array.isArray(node)) {
    const copy = [...node];
    copy[Number(segment)] = replaceAlongPath(
      copy[Number(segment)],
      segments,
      index + 1,
      update,
    );

    return copy;
  }

  const record = node as Record<string, unknown>;

  return {
    ...record,
    [segment]: replaceAlongPath(record[segment], segments, index + 1, update),
  };
}

/** The draft with one field renamed, keeping its position among siblings. */
export function renameDocumentField(
  root: Record<string, unknown>,
  containerPath: string,
  name: string,
  newName: string,
): Record<string, unknown> {
  return withContainerAtPath(root, containerPath, (container) => {
    // Array indices are positions, not names — nothing to rename.
    if (Array.isArray(container)) return container;

    return Object.fromEntries(
      Object.entries(container).map(([entryName, value]) =>
        entryName === name ? [newName, value] : [entryName, value],
      ),
    );
  });
}

/** The draft with the value of one field (or array element) replaced. */
export function setDocumentFieldValue(
  root: Record<string, unknown>,
  containerPath: string,
  segment: string,
  value: unknown,
): Record<string, unknown> {
  return withContainerAtPath(root, containerPath, (container) => {
    if (Array.isArray(container)) {
      const copy = [...container];
      copy[Number(segment)] = value;

      return copy;
    }

    return { ...container, [segment]: value };
  });
}

/** The draft without one field; array elements close the gap. */
export function removeDocumentField(
  root: Record<string, unknown>,
  containerPath: string,
  segment: string,
): Record<string, unknown> {
  return withContainerAtPath(root, containerPath, (container) => {
    if (Array.isArray(container)) {
      return container.filter((_, index) => index !== Number(segment));
    }

    return Object.fromEntries(
      Object.entries(container).filter(([entryName]) => entryName !== segment),
    );
  });
}

/**
 * The draft with a new entry inserted into the container at `containerPath`:
 * right after the sibling named `afterSegment`, or appended when no anchor
 * is given or it no longer exists. Object entries need a `name`; array
 * elements only have a position.
 */
export function insertDocumentField(
  root: Record<string, unknown>,
  containerPath: string,
  name: string | undefined,
  value: unknown,
  afterSegment?: string,
): Record<string, unknown> {
  return withContainerAtPath(root, containerPath, (container) => {
    if (Array.isArray(container)) {
      const copy = [...container];

      // splice clamps a stale past-the-end index, so that appends too.
      const insertIndex =
        afterSegment === undefined ? copy.length : Number(afterSegment) + 1;
      copy.splice(insertIndex, 0, value);

      return copy;
    }

    if (name === undefined) return container;

    const entries = Object.entries(container);

    // findIndex is -1 both when no anchor was given and when the anchor
    // has since been renamed or removed; either way the new entry appends.
    const anchorIndex = entries.findIndex(
      ([entryName]) => entryName === afterSegment,
    );
    const insertIndex = anchorIndex === -1 ? entries.length : anchorIndex + 1;

    entries.splice(insertIndex, 0, [name, value]);

    return Object.fromEntries(entries);
  });
}

/** Whether `name` is free in the container at `containerPath`. */
export function fieldNameAvailable(
  root: Record<string, unknown>,
  containerPath: string,
  name: string,
): boolean {
  const container = containerAtPath(root, containerPath);

  if (!container || Array.isArray(container)) return true;

  return !Object.hasOwn(container, name);
}
