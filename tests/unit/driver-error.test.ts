import { describe, expect, it } from "vitest";
import { driverErrorToHttpError } from "~~/server/utils/driver-error";

const CONTEXT = { failure: "Could not run the operation." };

function syntheticDriverError(
  overrides: { name?: string; code?: number },
  message = "driver detail",
): Error {
  return Object.assign(new Error(message), overrides);
}

describe("driverErrorToHttpError", () => {
  it("maps server-selection failures to 502", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError({ name: "MongoServerSelectionError" }),
      CONTEXT,
    );

    expect(error.statusCode).toBe(502);
    expect(error.statusMessage).toBe("Could not reach the cluster.");
    expect(error.message).toBe("driver detail");
  });

  it("collapses one reason repeated per resolved address", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError(
        { name: "MongoServerSelectionError" },
        "connect ECONNREFUSED ::1:27017, connect ECONNREFUSED 127.0.0.1:27017",
      ),
      CONTEXT,
    );

    expect(error.message).toBe("connect ECONNREFUSED ::1:27017");
  });

  it("keeps reasons that differ, one per replica-set member", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError(
        { name: "MongoServerSelectionError" },
        "connect ECONNREFUSED 10.0.0.1:27017, connect ETIMEDOUT 10.0.0.2:27017",
      ),
      CONTEXT,
    );

    expect(error.message).toBe(
      "connect ECONNREFUSED 10.0.0.1:27017, connect ETIMEDOUT 10.0.0.2:27017",
    );
  });

  it("leaves a message that carries no addresses alone", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError(
        { name: "MongoServerSelectionError" },
        "Server selection timed out after 5000 ms",
      ),
      CONTEXT,
    );

    expect(error.message).toBe("Server selection timed out after 5000 ms");
  });

  it("maps every MongoNetwork* error name to 502", () => {
    for (const name of ["MongoNetworkError", "MongoNetworkTimeoutError"]) {
      const error = driverErrorToHttpError(syntheticDriverError({ name }), CONTEXT);

      expect(error.statusCode).toBe(502);
    }
  });

  it.each([
    ["code 50 (MaxTimeMSExpired)", { code: 50 }],
    ["a CSOT expiry (MongoOperationTimeoutError)", { name: "MongoOperationTimeoutError" }],
  ])("maps %s to 504 with the generic message", (_label, overrides) => {
    const error = driverErrorToHttpError(
      syntheticDriverError(overrides, "operation exceeded time limit"),
      CONTEXT,
    );

    expect(error.statusCode).toBe(504);
    expect(error.statusMessage).toBe("The operation timed out.");
    expect(error.message).toBe("operation exceeded time limit");
  });

  it("prefers the caller's timeout story for 504 when given", () => {
    const error = driverErrorToHttpError(syntheticDriverError({ code: 50 }), {
      failure: "Could not run the pipeline.",
      timeoutMessage: "The pipeline exceeded the 10s preview budget.",
    });

    expect(error.statusCode).toBe(504);
    expect(error.message).toBe("The pipeline exceeded the 10s preview budget.");
  });

  it("maps code 11000 (duplicate key) to 409 keeping the failure text", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError({ code: 11000 }, "E11000 duplicate key"),
      CONTEXT,
    );

    expect(error.statusCode).toBe(409);
    expect(error.statusMessage).toBe("Could not run the operation.");
    expect(error.message).toBe("E11000 duplicate key");
  });

  it("maps anything else to 400 with the caller's failure text", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError({}, "unknown operator $frobnicate"),
      CONTEXT,
    );

    expect(error.statusCode).toBe(400);
    expect(error.statusMessage).toBe("Could not run the operation.");
    expect(error.message).toBe("unknown operator $frobnicate");
  });

  it("network classification wins over an error code", () => {
    const error = driverErrorToHttpError(
      syntheticDriverError({ name: "MongoNetworkError", code: 11000 }),
      CONTEXT,
    );

    expect(error.statusCode).toBe(502);
  });

  it("stringifies non-Error throwables into the message", () => {
    const error = driverErrorToHttpError("wire torn", CONTEXT);

    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("wire torn");
  });
});
