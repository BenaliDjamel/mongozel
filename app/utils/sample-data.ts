export interface SampleCollection {
  name: string;
  count: number;
}

export interface SampleDatabase {
  name: string;
  collections: SampleCollection[];
}

/** Simulated cluster contents, shown for every connection in the prototype. */
export const SAMPLE_DATABASES: SampleDatabase[] = [
  {
    name: "acme_core",
    collections: [
      { name: "users", count: 1204 },
      { name: "orders", count: 8931 },
      { name: "sessions", count: 43210 },
      { name: "invoices", count: 2117 },
      { name: "webhooks", count: 312 },
    ],
  },
  {
    name: "acme_billing",
    collections: [
      { name: "plans", count: 12 },
      { name: "subscriptions", count: 3486 },
      { name: "payments", count: 27540 },
    ],
  },
  {
    name: "analytics",
    collections: [
      { name: "events", count: 187254 },
      { name: "daily_rollups", count: 730 },
    ],
  },
];
