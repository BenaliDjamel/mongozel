export interface FetchErrorLike {
  data?: { message?: string };
  statusMessage?: string;
  message: string;
}

/** The most specific human-readable message a Nitro fetch error carries. */
export function fetchErrorMessage(error: FetchErrorLike): string {
  return error.data?.message || error.statusMessage || error.message;
}
