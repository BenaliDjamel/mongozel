// `data` is unknown, not `{ message?: string }`: since Nuxt 4.5 the useFetch
// error ref is NuxtError<unknown>, so a typed data field would reject it at
// every call site. The narrowing lives here instead.
export interface FetchErrorLike {
  data?: unknown;
  statusMessage?: string;
  message: string;
}

/** The most specific human-readable message a Nitro fetch error carries. */
export function fetchErrorMessage(error: FetchErrorLike): string {
  return dataMessage(error.data) || error.statusMessage || error.message;
}

function dataMessage(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;

  const { message } = data as { message?: unknown };

  return typeof message === "string" ? message : undefined;
}
