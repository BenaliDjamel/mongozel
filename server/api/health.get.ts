/** Liveness probe for containers and reverse proxies; intentionally unauthenticated. */
export default defineEventHandler(() => ({ status: "ok" as const }));
