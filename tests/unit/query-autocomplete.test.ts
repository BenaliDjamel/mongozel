import { describe, expect, it } from "vitest";
import type { QueryToken } from "~/utils/query-autocomplete";
import {
  applyQuerySuggestion,
  queryTokenAt,
  querySuggestionsAt,
} from "~/utils/query-autocomplete";

/** The token at the end of `query`, asserted to exist. */
function tokenAtEnd(query: string): QueryToken {
  const token = queryTokenAt(query, query.length);

  expect(token).toBeDefined();

  return token!;
}

describe("queryTokenAt", () => {
  it.each([
    ["at the start of the query", "na", { text: "na", start: 0 }],
    ["after {", "{ na", { text: "na", start: 2 }],
    ["after ,", "{ a: 1, st", { text: "st", start: 8 }],
    ["behind an opening quote", '{ "na', { text: "na", start: 3 }],
  ])("finds a key token %s", (_label, query, expected) => {
    expect(queryTokenAt(query, query.length)).toEqual({
      ...expected,
      position: "key",
    });
  });

  it.each([
    ["after :", "{ a: Ob", { text: "Ob", start: 5 }],
    ["after [", "{ a: [Ob", { text: "Ob", start: 6 }],
    ["for a $-prefixed word", "{ a: $se", { text: "$se", start: 5 }],
  ])("finds a value token %s", (_label, query, expected) => {
    expect(queryTokenAt(query, query.length)).toEqual({
      ...expected,
      position: "value",
    });
  });

  it("suggests nothing inside a string literal — a quote after : wraps a value", () => {
    const query = "{ a: 'te";

    expect(queryTokenAt(query, query.length)).toBeUndefined();
  });

  it("suggests nothing when the cursor sits on no token", () => {
    expect(queryTokenAt("{ ", 2)).toBeUndefined();
    expect(queryTokenAt("", 0)).toBeUndefined();
  });

  it("skips whitespace to find the structural character on the previous line", () => {
    const query = "{\n  na";

    expect(queryTokenAt(query, query.length)).toEqual({
      text: "na",
      start: 4,
      position: "key",
    });
  });

  it("treats dots as token characters, so nested paths stay one token", () => {
    const query = "{ user.na";

    expect(queryTokenAt(query, query.length)).toEqual({
      text: "user.na",
      start: 2,
      position: "key",
    });
  });
});

describe("querySuggestionsAt", () => {
  const FIELDS = ["created", "address.created", "name"];

  it("ranks prefix matches before substring matches", () => {
    const found = querySuggestionsAt("{ cr", 4, FIELDS, 8);

    expect(found?.suggestions.map((suggestion) => suggestion.label)).toEqual([
      "created",
      "address.created",
    ]);
  });

  it("excludes the field the token already spells out in full", () => {
    expect(querySuggestionsAt("{ name", 6, ["name"], 8)).toBeUndefined();
  });

  it("caps the list at the limit", () => {
    const found = querySuggestionsAt("{ aa", 4, ["aa1", "aa2", "aa3"], 2);

    expect(found?.suggestions).toHaveLength(2);
  });

  it("returns undefined when nothing matches", () => {
    expect(querySuggestionsAt("{ zz", 4, FIELDS, 8)).toBeUndefined();
  });

  it("offers BSON constructors in value position", () => {
    const found = querySuggestionsAt("{ a: Ob", 7, FIELDS, 8);

    expect(found?.suggestions.map((suggestion) => suggestion.label)).toEqual([
      "ObjectId",
    ]);
    expect(found?.suggestions[0]?.kind).toBe("bson");
  });
});

describe("applyQuerySuggestion", () => {
  it("parks the cursor between a constructor's empty quotes", () => {
    const query = "{ a: Ob";
    const found = querySuggestionsAt(query, query.length, [], 8)!;

    const applied = applyQuerySuggestion(
      query,
      found.token,
      query.length,
      found.suggestions[0]!,
    );

    expect(applied.query).toBe("{ a: ObjectId('')");
    expect(applied.query.slice(0, applied.cursor)).toBe("{ a: ObjectId('");
  });

  it("puts the cursor at the end of an inserted field path", () => {
    const applied = applyQuerySuggestion("{ na", tokenAtEnd("{ na"), 4, {
      label: "name",
      kind: "field",
      insert: "name",
    });

    expect(applied).toEqual({ query: "{ name", cursor: 6 });
  });

  it("quotes a dotted field path, which shell syntax requires", () => {
    const applied = applyQuerySuggestion("{ addr", tokenAtEnd("{ addr"), 6, {
      label: "address.city",
      kind: "field",
      insert: "address.city",
    });

    expect(applied.query).toBe('{ "address.city"');
  });

  it("skips the quotes when the user already opened one", () => {
    const applied = applyQuerySuggestion('{ "addr', tokenAtEnd('{ "addr'), 7, {
      label: "address.city",
      kind: "field",
      insert: "address.city",
    });

    expect(applied.query).toBe('{ "address.city');
  });
});
