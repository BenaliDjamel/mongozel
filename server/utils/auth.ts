import { createHash, timingSafeEqual } from "node:crypto";
import type { H3Event, SessionConfig } from "h3";
import { useSession } from "h3";

interface AuthSessionData {
  authenticated?: boolean;
}

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/**
 * The instance password, read at request time so a Docker `-e` flag works
 * without a rebuild. Empty means the instance runs without authentication.
 */
export function configuredPassword(): string {
  return process.env.MONGOZEL_PASSWORD?.trim() ?? "";
}

/** Compares over fixed-length digests so timing reveals nothing about either side. */
export function passwordMatches(candidate: string, expected: string): boolean {
  const candidateDigest = createHash("sha256").update(candidate).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();

  return timingSafeEqual(candidateDigest, expectedDigest);
}

/**
 * Seal secret for the session cookie, derived from the password: stable
 * across restarts, and changing the password invalidates every session.
 */
export function sessionSealSecret(password: string): string {
  return createHash("sha256").update(`mongozel-session:${password}`).digest("hex");
}

export async function useAuthSession(event: H3Event) {
  const config: SessionConfig = {
    name: "mongozel-session",
    password: sessionSealSecret(configuredPassword()),
    maxAge: SESSION_MAX_AGE_SECONDS,
    // Self-hosted instances often run over plain HTTP on a LAN; a Secure
    // cookie would silently never be stored there. HTTPS belongs to the
    // reverse proxy in front.
    cookie: { httpOnly: true, sameSite: "lax", secure: false, path: "/" },
  };

  return useSession<AuthSessionData>(event, config);
}

/**
 * Paths that must work without a session: the login flow itself, the
 * container health probe, and the framework's own asset and icon routes
 * (the login page cannot render without them).
 */
export function isPublicServerPath(pathname: string): boolean {
  if (pathname === "/login") return true;

  if (pathname === "/api/auth/login" || pathname === "/api/auth/session") return true;

  if (pathname === "/api/health") return true;

  if (pathname.startsWith("/api/_nuxt_icon/")) return true;

  if (pathname.startsWith("/_")) return true;

  return pathname === "/favicon.ico";
}
