import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { H3Event } from "h3";
import { createError } from "h3";
import { configuredPassword, isPublicServerPath } from "~~/server/utils/auth";

// The middleware relies on Nitro auto-imports. The pure helpers are the real
// ones (driven by vi.stubEnv), while sendRedirect and useAuthSession are
// controllable fakes: redirects resolve to a sentinel carrying their target,
// and the session serves whatever `sessionAuthenticated` holds.
const REDIRECT = Symbol("redirect");

const sendRedirect = vi.fn();
const readSession = vi.fn();

let sessionAuthenticated: boolean | undefined;

vi.stubGlobal("defineEventHandler", (handler: unknown) => handler);
vi.stubGlobal("createError", createError);
vi.stubGlobal("configuredPassword", configuredPassword);
vi.stubGlobal("isPublicServerPath", isPublicServerPath);
vi.stubGlobal("sendRedirect", (event: unknown, location: string, code: number) =>
  sendRedirect(location, code),
);
vi.stubGlobal("useAuthSession", async () => {
  readSession();
  return { data: { authenticated: sessionAuthenticated } };
});

const middleware = (await import("~~/server/middleware/auth")).default;

function requestFor(path: string): Promise<unknown> {
  return middleware({ path } as unknown as H3Event);
}

beforeEach(() => {
  sessionAuthenticated = undefined;
  sendRedirect.mockReset().mockReturnValue(REDIRECT);
  readSession.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("auth middleware without a configured password", () => {
  beforeEach(() => {
    vi.stubEnv("MONGOZEL_PASSWORD", "");
  });

  it("lets every request through without touching the session", async () => {
    await expect(requestFor("/api/documents/find")).resolves.toBeUndefined();

    expect(readSession).not.toHaveBeenCalled();
  });

  it("redirects /login back to the app", async () => {
    await expect(requestFor("/login")).resolves.toBe(REDIRECT);

    expect(sendRedirect).toHaveBeenCalledWith("/", 302);
  });
});

describe("auth middleware with a configured password", () => {
  beforeEach(() => {
    vi.stubEnv("MONGOZEL_PASSWORD", "hunter2");
  });

  it("serves public paths without reading the session, query strings included", async () => {
    await expect(requestFor("/api/health?probe=1")).resolves.toBeUndefined();

    expect(readSession).not.toHaveBeenCalled();
  });

  it("sends an authenticated visit to /login back to the app", async () => {
    sessionAuthenticated = true;

    await expect(requestFor("/login")).resolves.toBe(REDIRECT);

    expect(sendRedirect).toHaveBeenCalledWith("/", 302);
  });

  it("serves /login itself to an unauthenticated visitor", async () => {
    await expect(requestFor("/login")).resolves.toBeUndefined();

    expect(sendRedirect).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated API request with 401", async () => {
    await expect(requestFor("/api/documents/find")).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("redirects an unauthenticated page request to /login", async () => {
    await expect(requestFor("/connections/abc")).resolves.toBe(REDIRECT);

    expect(sendRedirect).toHaveBeenCalledWith("/login", 302);
  });

  it("lets an authenticated session through", async () => {
    sessionAuthenticated = true;

    await expect(requestFor("/api/documents/find")).resolves.toBeUndefined();
  });
});
