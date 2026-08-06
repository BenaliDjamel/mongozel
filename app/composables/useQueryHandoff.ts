import type { SavedAggregationStage } from "~/utils/saved-query";

// The channel's payloads carry only what the receiving view replays — a
// target collection plus the query. Saved queries carry these fields and
// more, so they are sent as-is; senders without a saved record (the
// follow-reference jump) build the minimal shape directly.

export interface FindQueryHandoff {
  kind: "find";
  db: string;
  collection: string;
  /** Shell-syntax filter text, run as soon as the collection shows. */
  text: string;
}

export interface AggregationHandoff {
  kind: "aggregate";
  db: string;
  collection: string;
  stages: SavedAggregationStage[];
}

type QueryHandoff = FindQueryHandoff | AggregationHandoff;

function targets(
  query: { db: string; collection: string },
  db: string,
  collection: string,
): boolean {
  return query.db === db && query.collection === collection;
}

/**
 * One-shot channel between whatever opens a collection with a query — the
 * sidebar's "My queries" list, a followed ObjectId reference — and the view
 * that replays it: the sender navigates to the collection while this holds
 * the query, and the documents or aggregations view takes it once that
 * collection is showing. State-based rather than an event, because the
 * receiving component may not exist yet when the query is sent.
 */
export function useQueryHandoff() {
  const handoff = useState<QueryHandoff | undefined>(
    "query-handoff",
    () => undefined,
  );

  const { setView } = useCollectionViews();

  function send(connectionId: string, query: QueryHandoff) {
    handoff.value = query;

    // Exactly one view replays each kind. Without this switch, a query
    // sent while its collection sits on the other view would load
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
  ): FindQueryHandoff | undefined {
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
  ): AggregationHandoff | undefined {
    const pending = handoff.value;

    if (pending?.kind !== "aggregate" || !targets(pending, db, collection)) {
      return undefined;
    }

    handoff.value = undefined;

    return pending;
  }

  return { handoff, send, takeFindQuery, takeAggregation };
}
