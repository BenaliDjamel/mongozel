import type { Ref } from "vue";

interface ProgressiveRevealOptions {
  /** Current length of the list being revealed. */
  itemCount: () => number;
  /** How many items each reveal step adds (and the initial count). */
  chunkSize: number;
}

/** How far below the viewport the sentinel triggers, so the next chunk is
 * mounted before the user can scroll into blank space. */
const PRELOAD_MARGIN_PX = 800;

/**
 * Reveals a long list in chunks instead of mounting every item at once: the
 * first chunk renders immediately, and each next chunk mounts when the
 * sentinel element (rendered right after the revealed items) approaches the
 * viewport. Items the user never scrolls to are never mounted.
 *
 * The caller renders `list.slice(0, revealedCount)`, places the sentinel
 * after it while not `done`, and calls `reset` whenever the list is replaced.
 */
export function useProgressiveReveal(
  sentinel: Readonly<Ref<HTMLElement | null>>,
  options: ProgressiveRevealOptions,
) {
  const revealedCount = ref(options.chunkSize);

  const done = computed(() => revealedCount.value >= options.itemCount());

  function reset() {
    revealedCount.value = options.chunkSize;
  }

  let observer: IntersectionObserver | undefined;

  async function revealNextChunk() {
    revealedCount.value = Math.min(
      revealedCount.value + options.chunkSize,
      options.itemCount(),
    );

    // Observing an element always fires an initial intersection check, so
    // re-observing after the chunk mounted keeps revealing until the sentinel
    // is pushed out of range — a chunk shorter than the viewport cannot
    // strand the list.
    await nextTick();

    if (observer && sentinel.value) {
      observer.unobserve(sentinel.value);
      observer.observe(sentinel.value);
    }
  }

  onMounted(() => {
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) revealNextChunk();
      },
      { rootMargin: `${PRELOAD_MARGIN_PX}px 0px` },
    );

    // The sentinel mounts and unmounts with the list (loading states, done).
    watch(
      sentinel,
      (element, previousElement) => {
        if (previousElement) observer?.unobserve(previousElement);
        if (element) observer?.observe(element);
      },
      { immediate: true, flush: "post" },
    );
  });

  onBeforeUnmount(() => observer?.disconnect());

  return { revealedCount, done, reset };
}
