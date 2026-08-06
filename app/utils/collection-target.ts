/** One collection of one connection — what per-collection state is keyed by. */
export interface CollectionTarget {
  connectionId: string;
  db: string;
  collection: string;
}

/** Map key of one open collection — shared by every per-collection state
 * map (views, query bars), so they agree on what "the same collection" is. */
export function collectionTargetKey(target: CollectionTarget): string {
  return `${target.connectionId}/${target.db}/${target.collection}`;
}
