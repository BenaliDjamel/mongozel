import { describe, expect, it } from "vitest";
import { restoreStoredList } from "~/utils/stored-list";

interface Fruit {
  name: string;
}

const isFruit = (value: unknown): value is Fruit =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Fruit).name === "string";

describe("restoreStoredList", () => {
  it("restores a valid list untouched, leaving storage fresh", () => {
    const raw = JSON.stringify([{ name: "kiwi" }, { name: "fig" }]);

    expect(restoreStoredList(raw, isFruit)).toEqual({
      items: [{ name: "kiwi" }, { name: "fig" }],
      storageIsStale: false,
    });
  });

  it("treats an empty stored array as valid", () => {
    expect(restoreStoredList("[]", isFruit)).toEqual({
      items: [],
      storageIsStale: false,
    });
  });

  it.each([
    { scenario: "corrupt JSON", raw: "{ not json" },
    { scenario: "a JSON object", raw: '{"name":"kiwi"}' },
    { scenario: "a JSON scalar", raw: '"kiwi"' },
    { scenario: "JSON null", raw: "null" },
  ])("recovers from $scenario with an empty list, storage stale", ({ raw }) => {
    expect(restoreStoredList(raw, isFruit)).toEqual({
      items: [],
      storageIsStale: true,
    });
  });

  it("drops foreign entries and marks the storage stale", () => {
    const raw = JSON.stringify([{ name: "kiwi" }, { count: 3 }, "stray", null]);

    expect(restoreStoredList(raw, isFruit)).toEqual({
      items: [{ name: "kiwi" }],
      storageIsStale: true,
    });
  });

  it("applies migrations and marks upgraded storage stale", () => {
    const raw = JSON.stringify([{ fruitName: "kiwi" }, { name: "fig" }]);

    const migrate = (value: unknown) => {
      const record = value as { fruitName?: unknown };

      return typeof record?.fruitName === "string"
        ? { name: record.fruitName }
        : value;
    };

    expect(restoreStoredList(raw, isFruit, migrate)).toEqual({
      items: [{ name: "kiwi" }, { name: "fig" }],
      storageIsStale: true,
    });
  });

  it("lets a migration drop an entry by returning null", () => {
    const raw = JSON.stringify([{ name: "seed-kiwi" }, { name: "fig" }]);

    const migrate = (value: unknown) =>
      isFruit(value) && value.name.startsWith("seed-") ? null : value;

    expect(restoreStoredList(raw, isFruit, migrate)).toEqual({
      items: [{ name: "fig" }],
      storageIsStale: true,
    });
  });

  it("keeps storage fresh when the migration passes everything through", () => {
    const raw = JSON.stringify([{ name: "kiwi" }]);

    const result = restoreStoredList(raw, isFruit, (value) => value);

    expect(result.storageIsStale).toBe(false);
  });
});
