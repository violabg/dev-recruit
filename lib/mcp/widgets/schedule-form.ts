/**
 * Scheduling form widget model: the session of one application phase,
 * prefilled with what the assistant knows and, by default, the default
 * interviewers of the phase. A person confirms it in the widget.
 */

import type { SchedulingData } from "@/lib/data/sessions";
import type { OpenScheduleFormInput } from "@/lib/schemas";
import { links } from "../links";
import type { ScheduleFormWidget } from "./types";

/** App-only tool the widget calls when a person presses "Pianifica" */
export const SCHEDULE_TOOL = "schedule_session";

const DEFAULT_DURATION_MINUTES = 60;

export function scheduleFormWidget(
  data: SchedulingData,
  input: OpenScheduleFormInput,
): ScheduleFormWidget {
  const known = new Set(data.interviewerOptions.map((option) => option.id));
  const proposed = input.interviewerIds?.filter((id) => known.has(id));

  return {
    kind: "schedule-form",
    application: {
      id: data.applicationId,
      candidateName: data.candidateName,
      positionTitle: data.positionTitle,
    },
    phase: { applicationPhaseId: data.applicationPhaseId, name: data.phaseName },
    prefill: {
      scheduledAt: input.scheduledAt ?? "",
      durationMinutes: input.durationMinutes ?? DEFAULT_DURATION_MINUTES,
      meetingUrl: input.meetingUrl ?? "",
      interviewerIds: [...new Set(proposed?.length ? proposed : data.defaultInterviewerIds)],
    },
    interviewerOptions: data.interviewerOptions.map((option) => ({
      id: option.id,
      name: option.name,
      email: option.email,
    })),
    preparationUrl: data.isPrepared
      ? null
      : links.phasePreparation(data.positionId, data.positionPhaseId),
    activeSessionUrl: data.activeSessionId ? links.session(data.activeSessionId) : null,
    tools: { schedule: SCHEDULE_TOOL },
    url: links.newSession(data.applicationId, data.applicationPhaseId),
  };
}
