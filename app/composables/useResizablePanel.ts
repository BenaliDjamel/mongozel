export interface ResizablePanelOptions {
  /** localStorage key the chosen width persists under. */
  storageKey: string;
  /** Width bounds and starting point, in px. */
  min: number;
  max: number;
  defaultWidth: number;
  /** How far arrow keys move the handle, in px. */
  keyboardStep?: number;
}

/**
 * Drag-to-resize state for a panel whose handle sits on its right edge.
 * Returns a `style` binding for the panel and `separatorProps` to v-bind onto
 * the handle element (accessibility attributes + pointer/keyboard handlers);
 * the handle's look, aria-label and title stay with the caller.
 */
export function useResizablePanel(options: ResizablePanelOptions) {
  const { storageKey, min, max, defaultWidth, keyboardStep = 16 } = options;

  const clamp = (value: number) => Math.min(max, Math.max(min, value));

  const width = ref(defaultWidth);

  if (import.meta.client) {
    try {
      const stored = Number(localStorage.getItem(storageKey));
      if (stored) width.value = clamp(stored);
    } catch {
      // Storage unavailable — keep the default.
    }
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, String(width.value));
    } catch {
      // Storage unavailable — width lasts for the session only.
    }
  }

  function startResize(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    const startX = event.clientX;
    const startWidth = width.value;

    // Capture keeps the drag alive when the cursor outruns the handle.
    handle.setPointerCapture(event.pointerId);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const move = (moveEvent: PointerEvent) => {
      width.value = clamp(startWidth + moveEvent.clientX - startX);
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      persist();
    };

    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop, { once: true });
    handle.addEventListener("pointercancel", stop, { once: true });
  }

  function nudge(delta: number) {
    width.value = clamp(width.value + delta);
    persist();
  }

  function reset() {
    width.value = defaultWidth;
    persist();
  }

  const style = computed(() => ({ width: `${width.value}px` }));

  const separatorProps = computed(() => ({
    role: "separator" as const,
    "aria-orientation": "vertical" as const,
    "aria-valuenow": width.value,
    "aria-valuemin": min,
    "aria-valuemax": max,
    tabindex: 0,
    onPointerdown: (event: PointerEvent) => {
      event.preventDefault();
      startResize(event);
    },
    onDblclick: reset,
    // Window-splitter keys: arrows nudge, Home/End jump to the bounds (per
    // the WAI-ARIA pattern). Enter deviates from the pattern's collapse/
    // restore — this splitter has no collapsed state — and instead restores
    // the default width, the double-click's keyboard equivalent.
    onKeydown: (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowLeft":
          nudge(-keyboardStep);
          break;
        case "ArrowRight":
          nudge(keyboardStep);
          break;
        case "Home":
          nudge(min - width.value);
          break;
        case "End":
          nudge(max - width.value);
          break;
        case "Enter":
          reset();
          break;
        default:
          return;
      }

      event.preventDefault();
    },
  }));

  return { width, style, separatorProps, nudge, reset };
}
