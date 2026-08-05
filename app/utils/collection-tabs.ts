/** An open collection tab, addressed by database and collection name. */
export interface CollectionTab {
  db: string;
  collection: string;
  /** Pinned tabs sit at the front of the strip and survive "close all". */
  pinned: boolean;
}

export function isSameTab(a: CollectionTab, b: CollectionTab): boolean {
  return a.db === b.db && a.collection === b.collection;
}

export function findTabIndex(tabs: CollectionTab[], tab: CollectionTab): number {
  return tabs.findIndex((candidate) => isSameTab(candidate, tab));
}

/** Pinned tabs first, each group keeping the order the tabs were opened in. */
export function pinnedFirst(tabs: CollectionTab[]): CollectionTab[] {
  return [
    ...tabs.filter((tab) => tab.pinned),
    ...tabs.filter((tab) => !tab.pinned),
  ];
}

export function withPinToggled(
  tabs: CollectionTab[],
  tab: CollectionTab,
): CollectionTab[] {
  const updated = tabs.map((candidate) =>
    isSameTab(candidate, tab)
      ? { ...candidate, pinned: !candidate.pinned }
      : candidate,
  );

  return pinnedFirst(updated);
}

export function withoutTab(
  tabs: CollectionTab[],
  tab: CollectionTab,
): CollectionTab[] {
  return tabs.filter((candidate) => !isSameTab(candidate, tab));
}

/** "Close all" spares pinned tabs — that is what pinning protects against. */
export function withoutUnpinnedTabs(tabs: CollectionTab[]): CollectionTab[] {
  return tabs.filter((tab) => tab.pinned);
}

/**
 * Whether closing tabs removed the one the user was on. With no active tab
 * there was nothing to lose, so callers must leave the selection untouched.
 */
export function activeTabWasClosed(
  remainingTabs: CollectionTab[],
  activeTab: CollectionTab | undefined,
): boolean {
  if (!activeTab) return false;

  return findTabIndex(remainingTabs, activeTab) === -1;
}

/**
 * The tab that takes over after the one at `closedIndex` is gone: its
 * right-hand neighbor, else its left one, else nothing.
 *
 * `remainingTabs` is the list *after* the removal, so the closed tab's index
 * now points at its former right-hand neighbor.
 */
export function tabAfterClose(
  remainingTabs: CollectionTab[],
  closedIndex: number,
): CollectionTab | undefined {
  return remainingTabs[closedIndex] ?? remainingTabs[closedIndex - 1];
}
