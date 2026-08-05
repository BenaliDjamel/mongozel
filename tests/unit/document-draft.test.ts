import { describe, expect, it } from "vitest";
import {
  fieldNameAvailable,
  insertDocumentField,
  removeDocumentField,
  renameDocumentField,
  setDocumentFieldValue,
} from "~/utils/document-draft";

/** A root with a subdocument and an array of subdocuments. */
function createDraft() {
  return {
    name: "Widget",
    dimensions: { width: 4, height: 9 },
    reviews: [
      { author: "Ada", stars: 5 },
      { author: "Linus", stars: 3 },
    ],
  };
}

describe("renameDocumentField", () => {
  it("keeps the renamed field's position among its siblings", () => {
    const result = renameDocumentField(
      createDraft(),
      "dimensions",
      "width",
      "w",
    );

    expect(result.dimensions).toEqual({ w: 4, height: 9 });
    expect(Object.keys(result.dimensions as object)).toEqual(["w", "height"]);
  });

  it("renames at the document root when containerPath is empty", () => {
    const result = renameDocumentField(createDraft(), "", "dimensions", "size");

    expect(Object.keys(result)).toEqual(["name", "size", "reviews"]);
    expect(result.size).toEqual({ width: 4, height: 9 });
  });

  it("is a no-op on an array container — indices are positions, not names", () => {
    const draft = createDraft();

    const result = renameDocumentField(draft, "reviews", "0", "first");

    expect(result).toEqual(draft);
    expect(result.reviews).toBe(draft.reviews);
  });
});

describe("setDocumentFieldValue", () => {
  it("replaces an object field's value, keeping sibling order", () => {
    const result = setDocumentFieldValue(
      createDraft(),
      "dimensions",
      "height",
      10,
    );

    expect(result.dimensions).toEqual({ width: 4, height: 10 });
    expect(Object.keys(result.dimensions as object)).toEqual([
      "width",
      "height",
    ]);
  });

  it("replaces an array element by its index segment", () => {
    const draft = createDraft();
    const replacement = { author: "Grace", stars: 4 };

    const result = setDocumentFieldValue(draft, "reviews", "1", replacement);

    const reviews = result.reviews as unknown[];
    expect(reviews).toHaveLength(2);
    expect(reviews[0]).toBe(draft.reviews[0]);
    expect(reviews[1]).toBe(replacement);
  });
});

describe("removeDocumentField", () => {
  it("drops an object entry and keeps its siblings", () => {
    const result = removeDocumentField(createDraft(), "dimensions", "width");

    expect(result.dimensions).toEqual({ height: 9 });
  });

  it("closes the gap when an array element is removed", () => {
    const draft = createDraft();

    const result = removeDocumentField(draft, "reviews", "0");

    const reviews = result.reviews as unknown[];
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toBe(draft.reviews[1]);
  });
});

describe("insertDocumentField", () => {
  it.each([
    {
      scenario: "right after the anchor when it exists",
      afterSegment: "width",
      expectedKeys: ["width", "depth", "height"],
    },
    {
      scenario: "at the end when the anchor no longer exists",
      afterSegment: "vanished",
      expectedKeys: ["width", "height", "depth"],
    },
    {
      scenario: "at the end when no anchor is given",
      afterSegment: undefined,
      expectedKeys: ["width", "height", "depth"],
    },
  ])("lands $scenario", ({ afterSegment, expectedKeys }) => {
    const result = insertDocumentField(
      createDraft(),
      "dimensions",
      "depth",
      2,
      afterSegment,
    );

    const dimensions = result.dimensions as Record<string, unknown>;
    expect(Object.keys(dimensions)).toEqual(expectedKeys);
    expect(dimensions.depth).toBe(2);
  });

  it("splices an array element in at Number(afterSegment) + 1", () => {
    const draft = createDraft();
    const inserted = { author: "Grace", stars: 4 };

    const result = insertDocumentField(
      draft,
      "reviews",
      undefined,
      inserted,
      "0",
    );

    const reviews = result.reviews as unknown[];
    expect(reviews).toHaveLength(3);
    expect(reviews[0]).toBe(draft.reviews[0]);
    expect(reviews[1]).toBe(inserted);
    expect(reviews[2]).toBe(draft.reviews[1]);
  });

  it("appends to an array when afterSegment is undefined", () => {
    const draft = createDraft();
    const inserted = { author: "Grace", stars: 4 };

    const result = insertDocumentField(draft, "reviews", undefined, inserted);

    const reviews = result.reviews as unknown[];
    expect(reviews).toHaveLength(3);
    expect(reviews[2]).toBe(inserted);
  });

  it("appends to an array when afterSegment indexes past the end", () => {
    const draft = createDraft();
    const inserted = { author: "Grace", stars: 4 };

    const result = insertDocumentField(
      draft,
      "reviews",
      undefined,
      inserted,
      "9",
    );

    const reviews = result.reviews as unknown[];
    expect(reviews).toHaveLength(3);
    expect(reviews[2]).toBe(inserted);
  });
});

describe("fieldNameAvailable", () => {
  it.each([
    ["name", ""],
    ["width", "dimensions"],
  ])("is false for %s, already taken in container '%s'", (name, containerPath) => {
    expect(fieldNameAvailable(createDraft(), containerPath, name)).toBe(false);
  });

  it.each([
    ["sku", ""],
    ["depth", "dimensions"],
  ])("is true for %s, free in container '%s'", (name, containerPath) => {
    expect(fieldNameAvailable(createDraft(), containerPath, name)).toBe(true);
  });

  it("is always true in an array container, even for an occupied index", () => {
    expect(fieldNameAvailable(createDraft(), "reviews", "0")).toBe(true);
    expect(fieldNameAvailable(createDraft(), "reviews", "author")).toBe(true);
  });
});

describe("structural sharing", () => {
  it("copies every container along the edited path and shares untouched siblings", () => {
    const draft = createDraft();

    const result = setDocumentFieldValue(draft, "reviews.0", "stars", 4);

    expect(result).not.toBe(draft);
    expect(result.reviews).not.toBe(draft.reviews);

    const reviews = result.reviews as unknown[];
    expect(reviews[0]).not.toBe(draft.reviews[0]);
    expect(reviews[0]).toEqual({ author: "Ada", stars: 4 });

    expect(reviews[1]).toBe(draft.reviews[1]);
    expect(result.dimensions).toBe(draft.dimensions);
  });

  it("leaves the input draft untouched", () => {
    const draft = createDraft();

    setDocumentFieldValue(draft, "reviews.0", "stars", 4);

    expect(draft).toEqual(createDraft());
  });
});
