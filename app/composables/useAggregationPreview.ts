import type { AggregatePreviewRequest } from "#shared/api/types";
import type { FetchErrorLike } from "~/utils/fetch-error";

export type AggregationPreviewStatus = "idle" | "pending" | "success" | "error";

/** How long a stage card waits after its pipeline changed before fetching. */
export const STAGE_PREVIEW_DEBOUNCE_MS = 500;

const PREVIEW_CACHE_MAX_ENTRIES = 100;

/**
 * Session cache of preview samples by serialized request: toggling a stage
 * off and back on, or re-revealing a hidden panel, reuses the sample instead
 * of re-running the pipeline — the same serve-until-changed behavior the
 * documents view gets from Nuxt's payload cache. Least-recently-used
 * entries are evicted; hits refresh recency.
 */
const previewCache = new Map<string, Record<string, unknown>[]>();

function rememberPreview(key: string, documents: Record<string, unknown>[]) {
  previewCache.delete(key);
  previewCache.set(key, documents);

  if (previewCache.size > PREVIEW_CACHE_MAX_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;

    if (oldestKey !== undefined) previewCache.delete(oldestKey);
  }
}

/**
 * The documents a pipeline prefix produces, refetched when the request
 * meaningfully changes. Not useFetch: a preview request is conditional
 * (undefined means "nothing to preview" and resets to idle), which does not
 * fit useFetch's always-on reactive key — so caching and cancellation are
 * provided here instead. The watch key is the serialized request, so the
 * parent replanning every stage on any edit never refetches an unchanged
 * prefix; superseding a request aborts the in-flight one all the way to the
 * server, and a fetch id guards against a slow stale response landing over
 * a newer one.
 */
export function useAggregationPreview(
  request: () => AggregatePreviewRequest | undefined,
  options: { debounceMs?: number } = {},
) {
  const documentsApi = useDocumentsApi();
  const { connectionId } = useCollectionContext();

  const debounceMs = options.debounceMs ?? 0;

  const documents = ref<Record<string, unknown>[]>([]);
  const status = ref<AggregationPreviewStatus>("idle");
  const errorMessage = ref<string>();

  // The uri may carry credentials: cache under connectionId + its hash,
  // never its text. The id alone is not enough (editing a connection's uri
  // must invalidate), and the 32-bit hash alone can collide across saved
  // connections — together they identify the cluster, like every other
  // client cache key.
  const requestKey = computed(() => {
    const current = request();

    if (current === undefined) return undefined;

    const { uri, ...rest } = current;

    return JSON.stringify({
      ...rest,
      connectionId: connectionId.value,
      connection: fnv1aHash(uri),
    });
  });

  let latestFetchId = 0;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: AbortController | undefined;

  /** Invalidate whatever is pending or in flight; returns the new fetch id. */
  function supersede(): number {
    latestFetchId += 1;

    clearTimeout(debounceTimer);
    debounceTimer = undefined;

    inFlight?.abort();
    inFlight = undefined;

    return latestFetchId;
  }

  watch(
    requestKey,
    (key) => {
      const fetchId = supersede();

      if (key === undefined) {
        documents.value = [];
        errorMessage.value = undefined;
        status.value = "idle";
        return;
      }

      const cached = previewCache.get(key);

      if (cached) {
        // Re-remembering refreshes recency, so hot entries survive eviction.
        rememberPreview(key, cached);
        documents.value = cached;
        errorMessage.value = undefined;
        status.value = "success";
        return;
      }

      // Snapshotted while the watcher runs: the key no longer carries the
      // body (it holds a uri hash), and by fetch time request() may already
      // describe the next pipeline.
      const body = request();

      if (body === undefined) return;

      status.value = "pending";
      debounceTimer = setTimeout(
        () => runPreview(body, key, fetchId),
        debounceMs,
      );
    },
    { immediate: true },
  );

  async function runPreview(
    body: AggregatePreviewRequest,
    key: string,
    fetchId: number,
  ) {
    const controller = new AbortController();
    inFlight = controller;

    try {
      const result = await documentsApi.aggregatePreview(
        body,
        controller.signal,
      );

      if (fetchId !== latestFetchId) return;

      rememberPreview(key, result.documents);
      documents.value = result.documents;
      errorMessage.value = undefined;
      status.value = "success";
    } catch (error) {
      if (fetchId !== latestFetchId) return;

      documents.value = [];
      errorMessage.value = fetchErrorMessage(error as FetchErrorLike);
      status.value = "error";
    } finally {
      if (inFlight === controller) inFlight = undefined;
    }
  }

  onScopeDispose(() => {
    supersede();
  });

  return { documents, status, errorMessage };
}
