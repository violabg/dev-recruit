"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AutosaveStatus = "saved" | "saving" | "error";

/**
 * Debounced autosave of the interviewer's feedback draft: each change schedules
 * one save after `delay` ms; the last change before a save wins.
 */
export function useFeedbackAutosave<T>(
  save: (value: T) => Promise<void>,
  delay = 800,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<T | null>(null);
  const [status, setStatus] = useState<AutosaveStatus>("saved");

  const flush = useCallback(async () => {
    if (latest.current === null) return;
    const value = latest.current;
    latest.current = null;
    setStatus("saving");
    try {
      await save(value);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, [save]);

  const schedule = useCallback(
    (value: T) => {
      latest.current = value;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void flush();
      }, delay);
    },
    [delay, flush],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { status, schedule };
}
