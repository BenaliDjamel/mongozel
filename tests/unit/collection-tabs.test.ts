import { describe, it, expect } from "vitest";

import type { CollectionTab } from "~/utils/collection-tabs";
import {
  activeTabWasClosed,
  findTabIndex,
  isSameTab,
  pinnedFirst,
  tabAfterClose,
  withPinToggled,
  withoutTab,
  withoutUnpinnedTabs,
} from "~/utils/collection-tabs";

function tab(db: string, collection: string, pinned = false): CollectionTab {
  return { db, collection, pinned };
}

const users = tab("shop", "users");
const orders = tab("shop", "orders");
const events = tab("analytics", "events");

describe("isSameTab", () => {
  it("matches on database and collection, ignoring the pin state", () => {
    expect(isSameTab(users, tab("shop", "users", true))).toBe(true);
  });

  it("does not match same-named collections of different databases", () => {
    expect(isSameTab(users, tab("analytics", "users"))).toBe(false);
  });
});

describe("findTabIndex", () => {
  it("returns the position of the matching tab", () => {
    expect(findTabIndex([users, orders, events], orders)).toBe(1);
  });

  it("returns -1 when the tab is not open", () => {
    expect(findTabIndex([users], events)).toBe(-1);
  });
});

describe("pinnedFirst", () => {
  it("moves pinned tabs to the front, keeping each group's order", () => {
    const tabs = [users, tab("shop", "orders", true), events, tab("analytics", "sessions", true)];

    expect(pinnedFirst(tabs).map((entry) => entry.collection)).toEqual([
      "orders",
      "sessions",
      "users",
      "events",
    ]);
  });

  it("leaves a list without pins untouched", () => {
    expect(pinnedFirst([users, orders])).toEqual([users, orders]);
  });
});

describe("withPinToggled", () => {
  it("pins a tab and moves it to the front", () => {
    const result = withPinToggled([users, orders, events], events);

    expect(result[0]).toEqual(tab("analytics", "events", true));
    expect(result.map((entry) => entry.collection)).toEqual(["events", "users", "orders"]);
  });

  it("unpins a tab and moves it behind the remaining pins", () => {
    const tabs = [tab("shop", "users", true), tab("shop", "orders", true), events];

    const result = withPinToggled(tabs, users);

    expect(result.map((entry) => entry.collection)).toEqual(["orders", "users", "events"]);
    expect(result[1]?.pinned).toBe(false);
  });

  it("does not mutate the tabs it is given", () => {
    const tabs = [users];

    withPinToggled(tabs, users);

    expect(tabs[0]?.pinned).toBe(false);
  });

  it("returns the list unchanged when the tab is not open", () => {
    expect(withPinToggled([users, orders], events)).toEqual([users, orders]);
  });
});

describe("withoutTab", () => {
  it("drops the matching tab", () => {
    expect(withoutTab([users, orders, events], orders)).toEqual([users, events]);
  });
});

describe("withoutUnpinnedTabs", () => {
  it("keeps only pinned tabs", () => {
    const pinnedOrders = tab("shop", "orders", true);

    expect(withoutUnpinnedTabs([users, pinnedOrders, events])).toEqual([pinnedOrders]);
  });

  it("empties a list with no pins", () => {
    expect(withoutUnpinnedTabs([users, orders])).toEqual([]);
  });
});

describe("activeTabWasClosed", () => {
  const pinnedOrders = tab("shop", "orders", true);

  it.each([
    {
      scenario: "no tab was active",
      remainingTabs: [pinnedOrders],
      activeTab: undefined,
      expected: false,
    },
    {
      scenario: "the active tab survived",
      remainingTabs: [tab("shop", "users", true)],
      activeTab: users,
      expected: false,
    },
    {
      scenario: "the active tab is gone",
      remainingTabs: [pinnedOrders],
      activeTab: users,
      expected: true,
    },
    {
      scenario: "no tabs remain",
      remainingTabs: [],
      activeTab: users,
      expected: true,
    },
  ])("returns $expected when $scenario", ({ remainingTabs, activeTab, expected }) => {
    expect(activeTabWasClosed(remainingTabs, activeTab)).toBe(expected);
  });
});

describe("tabAfterClose", () => {
  it("activates the right-hand neighbor", () => {
    expect(tabAfterClose([users, events], 1)).toEqual(events);
  });

  it("falls back to the left-hand neighbor when the last tab closed", () => {
    expect(tabAfterClose([users, orders], 2)).toEqual(orders);
  });

  it("returns nothing when no tabs remain", () => {
    expect(tabAfterClose([], 0)).toBeUndefined();
  });
});
