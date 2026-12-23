"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

export type AutosaveStatus = "saved" | "saving" | "error";

export function useFeedbackAutosave<T>(
  save: (value: T) => Promise<void>,
  delay = 800,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<{ value: T } | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const [status, setStatus] = useState<AutosaveStatus>("saved");

  const flush = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    if (inFlight.current) return inFlight.current;
    if (!latest.current) return Promise.resolve(true);

    // All callers wait for the newest draft, including edits made during a save.
    async function drain() {
      while (latest.current) {
        const draft = latest.current;
        try {
          await save(draft.value);
        } catch {
          setStatus("error");
          return false;
        }
        if (latest.current === draft) latest.current = null;
      }
      setStatus("saved");
      return true;
    }

    inFlight.current = drain().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [save]);

  const schedule = useCallback(
    (value: T) => {
      latest.current = { value };
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  // Leaving the page right after an edit saves it
  const saveOnLeave = useEffectEvent(() => {
    if (timer.current) clearTimeout(timer.current);
    if (latest.current) void flush();
  });
  useEffect(() => () => saveOnLeave(), []);

  return { status, schedule, flush };
}
