"use client";

import { findInterviewerOverlapsAction } from "@/lib/actions/sessions";
import type { InterviewerOverlap } from "@/lib/data/interviewer-overlaps";
import { interviewerOverlapsSchema } from "@/lib/schemas/session";
import { useEffect, useState } from "react";

const PAUSE_MS = 400;

/**
 * The other sessions of the chosen interviewers at the planned time, looked up
 * after a pause in the typing. Empty while the values are incomplete or the
 * lookup fails: the warning never blocks the form.
 */
export function useInterviewerOverlaps(input: {
  scheduledAt: string;
  durationMinutes: number;
  interviewerIds: string[];
  sessionId?: string;
}): InterviewerOverlap[] {
  const parsed = interviewerOverlapsSchema.safeParse(input);
  // The query as text: the lookup runs again only when a value changes
  const query = parsed.success ? JSON.stringify(parsed.data) : null;
  const [found, setFound] = useState<{
    query: string;
    overlaps: InterviewerOverlap[];
  } | null>(null);

  useEffect(() => {
    if (!query) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await findInterviewerOverlapsAction(JSON.parse(query)).catch(
        () => null,
      );
      if (!stale && result && "overlaps" in result) {
        setFound({ query, overlaps: result.overlaps });
      }
    }, PAUSE_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  // An answer about other values is not shown
  return found && found.query === query ? found.overlaps : [];
}
