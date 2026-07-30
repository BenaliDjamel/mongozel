import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configuredPassword,
  isPublicServerPath,
  passwordMatches,
  sessionSealSecret,
} from "~~/server/utils/auth";

describe("configuredPassword", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the trimmed MONGOZEL_PASSWORD", () => {
    vi.stubEnv("MONGOZEL_PASSWORD", "  hunter2  ");

    expect(configuredPassword()).toBe("hunter2");
  });

  it("returns empty when the variable is unset or blank", () => {
    vi.stubEnv("MONGOZEL_PASSWORD", "");

    expect(configuredPassword()).toBe("");

    vi.stubEnv("MONGOZEL_PASSWORD", "   ");

    expect(configuredPassword()).toBe("");
  });
});

describe("passwordMatches", () => {
  it("accepts the exact password", () => {
    expect(passwordMatches("hunter2", "hunter2")).toBe(true);
  });

  it("rejects a wrong password, including one of a different length", () => {
    expect(passwordMatches("hunter3", "hunter2")).toBe(false);
    expect(passwordMatches("hunter", "hunter2")).toBe(false);
    expect(passwordMatches("", "hunter2")).toBe(false);
  });
});

describe("sessionSealSecret", () => {
  it("is deterministic and long enough for h3's seal minimum of 32 chars", () => {
    const secret = sessionSealSecret("hunter2");

    expect(secret).toBe(sessionSealSecret("hunter2"));
    expect(secret.length).toBeGreaterThanOrEqual(32);
  });

  it("changes when the password changes, so old sessions die", () => {
    expect(sessionSealSecret("hunter2")).not.toBe(sessionSealSecret("hunter3"));
  });

  it("is never the raw password", () => {
    expect(sessionSealSecret("hunter2")).not.toContain("hunter2");
  });
});

describe("isPublicServerPath", () => {
  it.each([
    "/login",
    "/api/auth/login",
    "/api/auth/session",
    "/api/health",
    "/api/_nuxt_icon/lucide.json",
    "/_nuxt/entry.js",
    "/favicon.ico",
  ])("allows %s without a session", (pathname) => {
    expect(isPublicServerPath(pathname)).toBe(true);
  });

  it.each([
    "/",
    "/connections/abc",
    "/api/databases",
    "/api/documents/find",
    "/api/auth/logout",
  ])("protects %s", (pathname) => {
    expect(isPublicServerPath(pathname)).toBe(false);
  });
});
