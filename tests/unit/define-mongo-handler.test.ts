import { beforeEach, describe, expect, it, vi } from "vitest";
import type { H3Event } from "h3";
import { createError, isError } from "h3";
import { MongoError } from "mongodb";
import { z } from "zod";

// The module under test relies on Nitro auto-imports. Provide them as globals
// before the dynamic import below, mirroring what Nitro injects at runtime:
// h3's real createError (so isError recognizes handler-authored errors), a
// readValidatedBody that reads the fake event's body and applies the
// validator (real h3 additionally rewrites thrown statusMessages, which is
// why the source only sets `message`), and swappable connect/error-mapping
// fakes the tests control per case.
const connect = vi.fn();
const mapDriverError = vi.fn();

vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
vi.stubGlobal("createError", createError);
vi.stubGlobal(
  "readValidatedBody",
  async (event: { body?: unknown }, validate: (raw: unknown) => unknown) =>
    validate(event.body),
);
vi.stubGlobal("getMongoClient", (uri: string) => connect(uri));
vi.stubGlobal("driverErrorToHttpError", (error: unknown, options: unknown) =>
  mapDriverError(error, options),
);

const { defineMongoHandler } = await import(
  "~~/server/utils/define-mongo-handler"
);

const requestSchema = z.object({
  uri: z.string(),
  limit: z.number().default(25),
});

function eventWithBody(body: unknown): H3Event {
  return { body } as unknown as H3Event;
}

const fakeClient = { kind: "fake-client" };

beforeEach(() => {
  connect.mockReset().mockResolvedValue(fakeClient);
  mapDriverError.mockReset().mockImplementation(() =>
    createError({ statusCode: 502, message: "mapped" }),
  );
});

describe("defineMongoHandler", () => {
  it("rejects an invalid body with a path-prefixed 400 before connecting", async () => {
    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Operation failed.",
      run: async () => "unreachable",
    });

    await expect(handler(eventWithBody({}))).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/^uri: /),
    });

    expect(connect).not.toHaveBeenCalled();
  });

  it("applies schema defaults and hands the client to run", async () => {
    const seen: unknown[] = [];

    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Operation failed.",
      run: async ({ client, body }) => {
        seen.push(client, body);
        return "result";
      },
    });

    await expect(
      handler(eventWithBody({ uri: "mongodb://localhost" })),
    ).resolves.toBe("result");

    expect(connect).toHaveBeenCalledWith("mongodb://localhost");
    expect(seen[0]).toBe(fakeClient);
    expect(seen[1]).toEqual({ uri: "mongodb://localhost", limit: 25 });
  });

  it("maps a connect failure through the driver-error taxonomy", async () => {
    connect.mockRejectedValue(new MongoError("unreachable"));

    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Could not connect.",
      run: async () => "unreachable",
    });

    await expect(
      handler(eventWithBody({ uri: "mongodb://down" })),
    ).rejects.toMatchObject({ statusCode: 502 });

    expect(mapDriverError).toHaveBeenCalledWith(expect.any(MongoError), {
      failure: "Could not connect.",
    });
  });

  it("passes handler-authored HTTP errors through untouched", async () => {
    const notFound = createError({ statusCode: 404, message: "No such document." });

    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Operation failed.",
      run: async () => {
        throw notFound;
      },
    });

    await expect(
      handler(eventWithBody({ uri: "mongodb://localhost" })),
    ).rejects.toBe(notFound);

    expect(isError(notFound)).toBe(true);
    expect(mapDriverError).not.toHaveBeenCalled();
  });

  it.each([
    { scenario: "a MongoError instance", error: new MongoError("boom") },
    {
      scenario: "a Mongo-named plain error",
      error: Object.assign(new Error("boom"), { name: "MongoServerError" }),
    },
  ])("maps $scenario from run, honoring the timeout message", async ({ error }) => {
    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Operation failed.",
      timeoutMessage: "Query took too long.",
      run: async () => {
        throw error;
      },
    });

    await expect(
      handler(eventWithBody({ uri: "mongodb://localhost" })),
    ).rejects.toMatchObject({ statusCode: 502 });

    expect(mapDriverError).toHaveBeenCalledWith(error, {
      failure: "Operation failed.",
      timeoutMessage: "Query took too long.",
    });
  });

  it("rethrows non-driver errors raw so they stay logged 500s", async () => {
    const bug = new TypeError("handler bug");

    const handler = defineMongoHandler({
      schema: requestSchema,
      failure: "Operation failed.",
      run: async () => {
        throw bug;
      },
    });

    await expect(
      handler(eventWithBody({ uri: "mongodb://localhost" })),
    ).rejects.toBe(bug);

    expect(mapDriverError).not.toHaveBeenCalled();
  });
});
