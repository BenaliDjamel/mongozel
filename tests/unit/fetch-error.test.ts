import { describe, expect, it } from "vitest";
import { fetchErrorMessage } from "~/utils/fetch-error";

describe("fetchErrorMessage", () => {
  it("prefers the server-sent data.message", () => {
    const message = fetchErrorMessage({
      data: { message: "uri: Invalid connection string." },
      statusMessage: "Bad Request",
      message: "400 Bad Request",
    });

    expect(message).toBe("uri: Invalid connection string.");
  });

  it("falls back to statusMessage, then message", () => {
    expect(
      fetchErrorMessage({ statusMessage: "Bad Gateway", message: "502" }),
    ).toBe("Bad Gateway");

    expect(fetchErrorMessage({ message: "Network error" })).toBe("Network error");
  });

  it("tolerates non-object data, as on NuxtError<unknown>", () => {
    expect(fetchErrorMessage({ data: "plain text", message: "fallback" })).toBe(
      "fallback",
    );

    expect(fetchErrorMessage({ data: null, message: "fallback" })).toBe(
      "fallback",
    );

    expect(
      fetchErrorMessage({ data: { message: 42 }, message: "fallback" }),
    ).toBe("fallback");
  });
});
