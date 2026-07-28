/** A query on its way from the sidebar to a collection's query bar. */
export interface QueryHandoff {
  db: string;
  collection: string;
  /** Normalized shell-syntax filter text, ready to run. */
  text: string;
}

/**
 * One-shot channel between the sidebar's "My queries" list and the query
 * bar: the sidebar sends a query while it navigates to its collection, and
 * the document list takes it once that collection is showing. State-based
 * rather than an event, because the receiving component may not exist yet
 * when the query is picked.
 */
export function useQueryHandoff() {
  const handoff = useState<QueryHandoff | undefined>(
    "query-handoff",
    () => undefined,
  );

  const collectionView = useCollectionView();

  function send(target: QueryHandoff) {
    handoff.value = target;

    // A handoff targets the documents view by definition — the query bar
    // lives there. Without this, a query picked while the aggregations view
    // is showing would run invisibly (or sit pending) in the hidden panel.
    collectionView.value = "documents";
  }

  /** The pending query for this collection, if any; taking it clears it. */
  function take(db: string, collection: string): string | undefined {
    const current = handoff.value;

    if (!current || current.db !== db || current.collection !== collection) {
      return undefined;
    }

    handoff.value = undefined;

    return current.text;
  }

  return { handoff, send, take };
}
