import type { FetchErrorLike } from "~/utils/fetch-error";

export interface ApiMutationOptions<Args extends unknown[], Result> {
  /** Runs after a successful mutation, with the result and the run's args. */
  onSuccess?: (result: Result, ...args: Args) => void;
  /** Runs after a failure, with the display-ready message. */
  onError?: (message: string) => void;
  /** Failures toast under this title instead of filling `errorMessage` —
   * for mutations with no inline error surface (export, undo). */
  toastErrorTitle?: string;
}

/**
 * The shared skeleton of every write call: one run in flight at a time, the
 * failure as a display-ready message, success side effects in one place.
 * `errorMessage` is owned by the caller between runs — clear it when the
 * surface that shows it resets (a modal reopening, an edit restarting).
 */
export function useApiMutation<Args extends unknown[], Result>(
  mutate: (...args: Args) => Promise<Result>,
  options: ApiMutationOptions<Args, Result> = {},
) {
  const toast = useToast();

  const pending = ref(false);
  const errorMessage = ref<string>();

  async function run(...args: Args) {
    if (pending.value) return;

    pending.value = true;
    errorMessage.value = undefined;

    try {
      const result = await mutate(...args);

      options.onSuccess?.(result, ...args);
    } catch (error) {
      const message = fetchErrorMessage(error as FetchErrorLike);

      if (options.toastErrorTitle) {
        toast.add({
          title: options.toastErrorTitle,
          description: message,
          icon: "i-lucide-file-x",
          color: "error",
        });
      } else {
        errorMessage.value = message;
      }

      options.onError?.(message);
    } finally {
      pending.value = false;
    }
  }

  return { pending, errorMessage, run };
}
