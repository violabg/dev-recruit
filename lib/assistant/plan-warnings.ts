import type { CurrentUser } from "@/lib/auth-server";
import {
  findInterviewerOverlaps,
  type InterviewerOverlap,
} from "@/lib/data/interviewer-overlaps";
import { getSessionPreparationFor } from "@/lib/data/sessions";
import type {
  AssistantPlan,
  AssistantPlanStep,
} from "@/lib/schemas/assistant-plan";
import { aiLogger } from "@/lib/services/logger";
import { viewerOf } from "@/lib/services/visibility";
import { formatDayMonth, formatTime } from "@/lib/utils/dates";
import { rescheduledWhen, type SessionWhen } from "./session-when";

const MAX_WARNING_LENGTH = 300;
const MAX_NAMED_OVERLAPS = 2;
const MINUTE = 60_000;

type PlannedSession = SessionWhen & { step: number; sessionId?: string };

/**
 * Adds to each planned session the overlaps the schedule form shows: other
 * sessions of the same interviewers, already in the agenda or in the plan
 * itself. A warning, never a refusal.
 */
export async function withOverlapWarnings(
  user: Pick<CurrentUser, "id" | "actor">,
  plan: AssistantPlan,
): Promise<AssistantPlan> {
  const planned: PlannedSession[] = [];
  const steps: AssistantPlanStep[] = [];

  for (const [index, step] of plan.steps.entries()) {
    try {
      const session = await plannedSession(user, step);
      if (!session) {
        steps.push(step);
        continue;
      }
      const overlaps = await findInterviewerOverlaps(session);
      // A session the plan has already moved is judged by its new time
      const moved = new Set(planned.map((other) => other.sessionId));
      const agenda = overlaps.filter(
        ({ sessionId }) => !moved.has(sessionId),
      );
      const inPlan = planned.filter((other) => overlap(session, other));
      planned.push({ ...session, step: index + 1 });
      steps.push(
        addWarning(step, [
          ...describeAgenda(agenda),
          ...inPlan.map(
            (other) =>
              `Stesso orario e intervistatore del passaggio ${other.step}.`,
          ),
        ]),
      );
    } catch (error) {
      aiLogger.warn("Overlap check of an assistant plan failed", { error });
      steps.push(
        addWarning(step, ["Sovrapposizioni degli intervistatori non verificate."]),
      );
    }
  }
  return { ...plan, steps };
}

async function plannedSession(
  user: Pick<CurrentUser, "id" | "actor">,
  step: AssistantPlanStep,
): Promise<(SessionWhen & { sessionId?: string }) | null> {
  if (step.action === "schedule_session") return step.params;
  if (step.action !== "reschedule_session") return null;
  const { sessionId } = step.params;
  // Created by an earlier step: it does not exist yet
  if (sessionId.startsWith("$step:")) return null;
  const current = await getSessionPreparationFor(sessionId, viewerOf(user));
  return current && { ...rescheduledWhen(current, step.params), sessionId };
}

function overlap(a: SessionWhen, b: SessionWhen): boolean {
  const start = (when: SessionWhen) => new Date(when.scheduledAt).getTime();
  const end = (when: SessionWhen) => start(when) + when.durationMinutes * MINUTE;
  return (
    start(a) < end(b) &&
    start(b) < end(a) &&
    a.interviewerIds.some((id) => b.interviewerIds.includes(id))
  );
}

function describeAgenda(overlaps: InterviewerOverlap[]): string[] {
  const named = overlaps
    .slice(0, MAX_NAMED_OVERLAPS)
    .map(
      ({ name, scheduledAt, endsAt }) =>
        `${name} ha già una sessione il ${formatDayMonth(scheduledAt)} dalle ${formatTime(scheduledAt)} alle ${formatTime(endsAt)}.`,
    );
  const rest = overlaps.length - named.length;
  return rest > 0 ? [...named, `Altre sovrapposizioni: ${rest}.`] : named;
}

function addWarning(step: AssistantPlanStep, found: string[]): AssistantPlanStep {
  if (found.length === 0) return step;
  // The overlaps come first: the cut may only touch the model's own words
  const warning = [...found, step.warning].filter(Boolean).join(" ");
  return {
    ...step,
    warning:
      warning.length > MAX_WARNING_LENGTH
        ? `${warning.slice(0, MAX_WARNING_LENGTH - 1)}…`
        : warning,
  };
}
