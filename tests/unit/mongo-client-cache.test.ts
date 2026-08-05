import { beforeEach, describe, expect, it, vi } from "vitest";

// The pooled-client cache is module state, so every case re-imports the module
// on a fresh registry. The driver is faked: these tests are about which client
// the cache hands out and when it lets go of one, not about connecting.
const { connect, close } = vi.hoisted(() => ({
  connect: vi.fn(),
  close: vi.fn(),
}));

vi.mock("mongodb", () => ({
  MongoClient: class {
    constructor(readonly uri: string) {}

    async connect() {
      await connect(this.uri);

      return this;
    }

    close() {
      return close(this.uri);
    }
  },
}));

const PRIMARY_URI = "mongodb://localhost:27017";
const OTHER_URI = "mongodb://localhost:27018";

let mongodb: typeof import("~~/server/utils/mongodb");

beforeEach(async () => {
  vi.resetModules();
  connect.mockReset().mockResolvedValue(undefined);
  close.mockReset().mockResolvedValue(undefined);

  mongodb = await import("~~/server/utils/mongodb");
});

describe("getMongoClient", () => {
  it("hands concurrent callers one pooled client per connection string", async () => {
    const [first, second] = await Promise.all([
      mongodb.getMongoClient(PRIMARY_URI),
      mongodb.getMongoClient(PRIMARY_URI),
    ]);

    expect(first).toBe(second);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("does not cache a failed connection attempt", async () => {
    connect.mockRejectedValueOnce(new Error("unreachable"));

    await expect(mongodb.getMongoClient(PRIMARY_URI)).rejects.toThrow("unreachable");
    await expect(mongodb.getMongoClient(PRIMARY_URI)).resolves.toBeDefined();

    expect(connect).toHaveBeenCalledTimes(2);
  });
});

describe("closeMongoClient", () => {
  it("closes the pool and makes the next request connect anew", async () => {
    const connected = await mongodb.getMongoClient(PRIMARY_URI);

    expect(mongodb.closeMongoClient(PRIMARY_URI)).toBe(true);
    await vi.waitFor(() => expect(close).toHaveBeenCalledWith(PRIMARY_URI));

    const reconnected = await mongodb.getMongoClient(PRIMARY_URI);

    expect(reconnected).not.toBe(connected);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("leaves every other connection string connected", async () => {
    const other = await mongodb.getMongoClient(OTHER_URI);
    await mongodb.getMongoClient(PRIMARY_URI);

    mongodb.closeMongoClient(PRIMARY_URI);

    await expect(mongodb.getMongoClient(OTHER_URI)).resolves.toBe(other);
    expect(close).not.toHaveBeenCalledWith(OTHER_URI);
  });

  it("reports that nothing was open for an unconnected string", () => {
    expect(mongodb.closeMongoClient(PRIMARY_URI)).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });

  it("still evicts a client whose connection never resolved", async () => {
    connect.mockReturnValueOnce(new Promise(() => {}));

    void mongodb.getMongoClient(PRIMARY_URI);

    expect(mongodb.closeMongoClient(PRIMARY_URI)).toBe(true);
    expect(mongodb.closeMongoClient(PRIMARY_URI)).toBe(false);
  });
});
