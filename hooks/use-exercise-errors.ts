"use client";

import { toast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/utils/action-result";
import { EXERCISE_INACTIVE_MESSAGE } from "@/lib/utils/exercise-attempt-utils";
import { useState } from "react";

/**
 * Failures of the candidate's actions. An exercise that closed in the
 * meantime takes the whole page (`isInactive`); any other is a toast.
 */
export function useExerciseErrors() {
  const [isInactive, setIsInactive] = useState(false);

  const showError = (cause: unknown, fallback: string) => {
    const message = errorMessage(cause, fallback);
    if (message === EXERCISE_INACTIVE_MESSAGE) setIsInactive(true);
    else toast.error("Errore", { description: message });
  };

  return { isInactive, showError };
}
