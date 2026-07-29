export interface RovingTablistOptions {
  /** Number of tabs currently rendered. */
  tabCount: () => number;
  /** Selection follows focus: arrows, Home/End, Enter and Space select. */
  onSelect: (index: number) => void;
  /** Delete closes the tab, for tablists whose tabs are closable. */
  onDelete?: (index: number) => void;
  /** P toggles the pin, for tablists whose tabs are pinnable. */
  onTogglePin?: (index: number) => void;
}

/**
 * Roving-tabindex keyboard machinery shared by the app's tablists: element
 * registration by index, focus moves, and the ArrowLeft/ArrowRight (with
 * wrap-around), Home/End, Enter/Space — and optionally Delete and P — keydown
 * protocol. Selection state stays with the caller; the caller decides each
 * tab's tabindex from it.
 */
export function useRovingTablist(options: RovingTablistOptions) {
  // Template refs land here by index, so keyboard moves can focus their target.
  const tabElements = ref<(HTMLElement | undefined)[]>([]);

  onBeforeUpdate(() => {
    tabElements.value = [];
  });

  function setTabElement(index: number, element: unknown) {
    tabElements.value[index] = (element as HTMLElement | null) ?? undefined;
  }

  async function focusTab(index: number) {
    await nextTick();
    tabElements.value[index]?.focus();
  }

  function handleTabKeydown(event: KeyboardEvent, index: number) {
    const lastIndex = options.tabCount() - 1;
    let targetIndex: number;

    switch (event.key) {
      case "ArrowRight":
        targetIndex = index === lastIndex ? 0 : index + 1;
        break;
      case "ArrowLeft":
        targetIndex = index === 0 ? lastIndex : index - 1;
        break;
      case "Home":
        targetIndex = 0;
        break;
      case "End":
        targetIndex = lastIndex;
        break;
      case "Delete":
        if (!options.onDelete) return;

        event.preventDefault();
        options.onDelete(index);
        return;
      case "p":
      case "P":
        if (!options.onTogglePin) return;

        event.preventDefault();
        options.onTogglePin(index);
        return;
      case "Enter":
      case " ":
        targetIndex = index;
        break;
      default:
        return;
    }

    event.preventDefault();
    options.onSelect(targetIndex);
    focusTab(targetIndex);
  }

  return { setTabElement, focusTab, handleTabKeydown };
}
