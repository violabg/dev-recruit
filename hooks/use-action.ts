"use client";

import { errorMessage, type ActionResult } from "@/lib/utils/action-result";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";
import { toast } from "@/components/ui/toast";

type SuccessOf<R> = Extract<R, { success: true }>;

export type RunActionOptions<R> = {
  /** Toast shown on success; a function receives the action's data */
  success?: string | ((data: SuccessOf<R>) => string);
  /** Fallback message when the failure carries none */
  error?: string;
  /** Error toast title: the message then becomes its description */
  errorTitle?: string;
  /** Called with the action's data after a success */
  onSuccess?: (data: SuccessOf<R>) => void | Promise<void>;
  /** Called with the message after a failure, instead of the error toast */
  onError?: (message: string) => void;
};

/**
 * The client side of every server action call: pending state, success and
 * error toasts, and the action's message on failure.
 *
 * ```tsx
 * const { run, isPending } = useAction();
 * run(() => saveThingAction(values), { success: "Salvato" });
 * ```
 *
 * `run` resolves with the action's data, or `null` on failure. An action that
 * returns nothing counts as a success with no data; one that redirects
 * navigates (its redirect is never caught as an error).
 */
export function useAction() {
  const [isPending, startTransition] = useTransition();

  function run<R extends ActionResult<object>>(
    call: () => Promise<R | void>,
    options: RunActionOptions<R> = {},
  ): Promise<SuccessOf<R> | null> {
    return new Promise((resolve) => {
      startTransition(async () => {
        const fail = (message: string) => {
          if (options.onError) options.onError(message);
          else if (options.errorTitle)
            toast.error(options.errorTitle, { description: message });
          else toast.error(message);
          resolve(null);
        };

        try {
          const result = await call();
          if (result && !result.success) {
            fail(errorMessage(result.error, options.error));
            return;
          }

          const data = (result ?? { success: true }) as SuccessOf<R>;
          const success =
            typeof options.success === "function"
              ? options.success(data)
              : options.success;
          if (success) toast.success(success);
          await options.onSuccess?.(data);
          resolve(data);
        } catch (error) {
          // A redirect() or notFound() of the action is Next's navigation,
          // not a failure: let the router handle it
          unstable_rethrow(error);
          fail(errorMessage(error, options.error));
        }
      });
    });
  }

  return { run, isPending };
}
