"use server";

import { routes } from "@/lib/routes";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "../auth-server";
import prisma from "../prisma";
import {
  findInterviewerOverlaps,
  type InterviewerOverlap,
} from "../data/interviewer-overlaps";
import {
  interviewerOverlapsSchema,
  type InterviewerOverlapsInput,
} from "../schemas/session";
import {
  rescheduleSessionSchema,
  saveSessionQuestionsSchema,
  scheduleSessionSchema,
  sessionIdSchema,
  type RescheduleSessionInput,
  type SaveSessionQuestionsInput,
  type ScheduleSessionInput,
  type SessionIdInput,
} from "../schemas";
import {
  assertOrganizer,
  assertSessionMember,
} from "../services/access";
import { toActor } from "../services/actor";
import {
  isEntraRef,
  resolveMicrosoftInterviewerRefs,
} from "../services/microsoft-directory";
import {
  addLiveSessionQuestion,
  assertSessionStatus,
  cancelSession,
  completeSession,
  loadSession,
  markSessionNoShow,
  rescheduleSession,
  saveSessionQuestions,
  scheduleSession,
  startSession,
} from "../services/sessions";
import { openSessionExercise } from "../services/session-exercises";
import { generateSessionQuestions } from "../services/ai/session-questions";
import { CV_NO_TEXT_REASON, resumeSupport } from "../utils/file-validation";
import { extractResumeText } from "../services/resume-evaluation";
import { resumePublicUrl } from "../services/r2-storage";
import type { ActionResult } from "../utils/action-result";
import {
  invalidateExerciseAttemptCache,
  invalidateSessionChange,
  invalidateUserCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

/** Other sessions of the chosen interviewers at the planned time: a warning, never a refusal. */
export async function findInterviewerOverlapsAction(
  input: InterviewerOverlapsInput,
): Promise<ActionResult<{ overlaps: InterviewerOverlap[] }>> {
  return runAction("findInterviewerOverlapsAction", async () => {
    const user = await requireUser();
    // Only who can hold a position plans its sessions
    if (user.actor === "interviewer") throw new UserError("Accesso non disponibile");
    return {
      overlaps: await findInterviewerOverlaps(interviewerOverlapsSchema.parse(input)),
    };
  });
}

/** Creates the session and opens its page: the responsible or an admin. */
export async function scheduleSessionAction(
  input: ScheduleSessionInput,
): Promise<ActionResult> {
  return runAction("scheduleSessionAction", async () => {
    const user = await requireUser();
    const payload = scheduleSessionSchema.parse(input);
    const actor = toActor(user);

    if (payload.interviewerIds.some(isEntraRef)) {
      const appPhase = await prisma.applicationPhase.findUnique({
        where: { id: payload.applicationPhaseId },
        select: { application: { select: { positionId: true } } },
      });
      if (!appPhase) {
        throw new UserError("Fase della candidatura non trovata");
      }

      await assertOrganizer(prisma, actor, appPhase.application.positionId);
      const resolved = await resolveMicrosoftInterviewerRefs(
        prisma,
        payload.interviewerIds,
      );
      if (resolved.provisionedAny) {
        invalidateUserCache();
      }
      payload.interviewerIds = resolved.ids;
    }

    const result = await scheduleSession(actor, payload);

    invalidateSessionChange(result);

    redirect(routes.session(result.sessionId));
  });
}

/** Changes date, duration, link and panel of a scheduled session. */
export async function rescheduleSessionAction(
  input: RescheduleSessionInput,
): Promise<ActionResult> {
  return runAction("rescheduleSessionAction", async () => {
    const user = await requireUser();
    const payload = rescheduleSessionSchema.parse(input);
    const actor = toActor(user);

    if (payload.interviewerIds.some(isEntraRef)) {
      const session = await loadSession(prisma, payload.sessionId);
      await assertOrganizer(prisma, actor, session.positionId);
      const resolved = await resolveMicrosoftInterviewerRefs(
        prisma,
        payload.interviewerIds,
      );
      if (resolved.provisionedAny) {
        invalidateUserCache();
      }
      payload.interviewerIds = resolved.ids;
    }

    const result = await rescheduleSession(actor, payload);

    invalidateSessionChange(result);
  });
}

export async function cancelSessionAction(
  input: SessionIdInput,
): Promise<ActionResult> {
  return runAction("cancelSessionAction", async () => {
    const user = await requireUser();
    const payload = sessionIdSchema.parse(input);

    const result = await cancelSession(toActor(user), payload);

    invalidateSessionChange(result, { exerciseAttemptId: null });
  });
}

export async function markSessionNoShowAction(
  input: SessionIdInput,
): Promise<ActionResult> {
  return runAction("markSessionNoShowAction", async () => {
    const user = await requireUser();
    const payload = sessionIdSchema.parse(input);

    const result = await markSessionNoShow(toActor(user), payload);

    invalidateSessionChange(result, { exerciseAttemptId: null });
  });
}

export async function startSessionAction(
  input: SessionIdInput,
): Promise<ActionResult> {
  return runAction("startSessionAction", async () => {
    const user = await requireUser();
    const payload = sessionIdSchema.parse(input);

    const result = await startSession(toActor(user), payload);

    invalidateSessionChange(result);
  });
}

export async function completeSessionAction(
  input: SessionIdInput,
): Promise<ActionResult> {
  return runAction("completeSessionAction", async () => {
    const user = await requireUser();
    const payload = sessionIdSchema.parse(input);

    const result = await completeSession(toActor(user), payload);

    invalidateSessionChange(result, { exerciseAttemptId: result.exerciseAttemptId });
  });
}

/** Read-only proposal of personalized questions from the candidate's CV. */
export async function generateSessionQuestionsAction(
  input: SessionIdInput & { specificModel?: string },
): Promise<ActionResult<{ questions: { text: string; origin: "cv" | "resume_gap"; sourceRef: string }[] }>> {
  return runAction("generateSessionQuestionsAction", async () => {
    const user = await requireUser();
    const { sessionId } = sessionIdSchema.parse({
      sessionId: input.sessionId,
    });

    const session = await loadSession(prisma, sessionId);
    await assertSessionMember(prisma, toActor(user), session);
    assertSessionStatus(
      session,
      ["scheduled"],
      "Le domande personalizzate si modificano solo prima della sessione",
    );

    const candidate = await prisma.candidate.findUnique({
      where: { id: session.candidateId },
      select: { resumeUrl: true },
    });

    const support = resumeSupport(candidate?.resumeUrl);
    if (!support.usable) throw new UserError(support.reason);
    let resumeText: string;
    try {
      resumeText = await extractResumeText(
        resumePublicUrl(candidate!.resumeUrl!),
      );
    } catch {
      throw new UserError("Il CV non è leggibile: inserisci le domande a mano");
    }

    if (resumeText.trim().length < 50) throw new UserError(CV_NO_TEXT_REASON);

    const [phase, preparation] = await Promise.all([
      prisma.positionPhase.findUnique({
        where: { id: session.positionPhaseId },
        select: { name: true, type: true, position: { select: { title: true, skills: true, description: true } } },
      }),
      prisma.phasePreparation.findUnique({
        where: { positionPhaseId: session.positionPhaseId },
        select: {
          items: {
            orderBy: { order: "asc" },
            select: { text: true },
          },
        },
      }),
    ]);

    if (!phase) {
      throw new UserError("Fase non trovata");
    }

    const result = await generateSessionQuestions({
      resumeText,
      phaseType: phase.type,
      phaseName: phase.name,
      position: phase.position,
      existingItems: preparation?.items.map((item) => item.text) ?? [],
      specificModel: input.specificModel,
    });

    return { questions: result.questions };
  });
}

/** Replaces the personalized questions while the session is scheduled. */
export async function saveSessionQuestionsAction(
  input: SaveSessionQuestionsInput,
): Promise<ActionResult> {
  return runAction("saveSessionQuestionsAction", async () => {
    const user = await requireUser();
    const payload = saveSessionQuestionsSchema.parse(input);

    const result = await saveSessionQuestions(toActor(user), payload);

    invalidateSessionChange(result);
  });
}

/** A panel member adds a question during the session, shared with the panel. */
export async function addLiveSessionQuestionAction(input: {
  sessionId: string;
  text: string;
}): Promise<ActionResult> {
  return runAction("addLiveSessionQuestionAction", async () => {
    const user = await requireUser();
    const { sessionId } = sessionIdSchema.parse({ sessionId: input.sessionId });
    const result = await addLiveSessionQuestion(toActor(user), {
      sessionId,
      text: String(input.text ?? "").slice(0, 500),
    });
    invalidateSessionChange(result);
  });
}

/** Opens (or reuses) the exercise attempt of the session and returns its link. */
export async function openSessionExerciseAction(
  input: SessionIdInput,
): Promise<ActionResult<{ url: string }>> {
  return runAction("openSessionExerciseAction", async () => {
    const user = await requireUser();
    const payload = sessionIdSchema.parse(input);

    const result = await openSessionExercise(toActor(user), payload);

    invalidateSessionChange(result, {
      exerciseAttemptId: result.exerciseAttemptId,
    });

    const requestHeaders = await headers();
    const host = requestHeaders.get("host") ?? "localhost:3000";
    const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";

    return {
      url: `${protocol}://${host}/recruiting/${result.token}`,
    };
  });
}
