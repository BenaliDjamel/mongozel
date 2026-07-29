import type {
  SavedAggregation,
  SavedFindQuery,
  SavedQuery,
} from "~/utils/saved-query";

function targets(query: SavedQuery, db: string, collection: string): boolean {
  return query.db === db && query.collection === collection;
}

/**
 * One-shot channel between the sidebar's "My queries" list and the view that
 * replays an entry: the sidebar sends a saved query while it navigates to its
 * collection, and the documents or aggregations view takes it once that
 * collection is showing. State-based rather than an event, because the
 * receiving component may not exist yet when the entry is picked.
 */
export function useSavedQueryHandoff() {
  const handoff = useState<SavedQuery | undefined>(
    "saved-query-handoff",
    () => undefined,
  );

  const { setView } = useCollectionViews();

  function send(connectionId: string, query: SavedQuery) {
    handoff.value = query;

    // Exactly one view replays each kind. Without this switch, an entry
    // picked while its collection sits on the other view would load
    // invisibly (or sit pending) in the hidden panel.
    setView(
      { connectionId, db: query.db, collection: query.collection },
      query.kind === "find" ? "documents" : "aggregations",
    );
  }

  /** The pending filter for this collection, if any; taking it clears it. */
  function takeFindQuery(
    db: string,
    collection: string,
  ): SavedFindQuery | undefined {
    const pending = handoff.value;

    if (pending?.kind !== "find" || !targets(pending, db, collection)) {
      return undefined;
    }

    handoff.value = undefined;

    return pending;
  }

  /** The pending pipeline for this collection, if any; taking it clears it. */
  function takeAggregation(
    db: string,
    collection: string,
  ): SavedAggregation | undefined {
    const pending = handoff.value;

    if (pending?.kind !== "aggregate" || !targets(pending, db, collection)) {
      return undefined;
    }

    handoff.value = undefined;

    return pending;
  }

  return { handoff, send, takeFindQuery, takeAggregation };
}
