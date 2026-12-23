"use server";

import { requireOpenPosition } from "../services/candidates";

import { requireUser } from "../auth-server";
import prisma from "../prisma";
import {
  addApplicationToPositionSchema,
  addCandidatesToPositionSchema,
  candidateNotifiedSchema,
  importPracticalInfoValueSchema,
  triageApplicationSchema,
  updatePracticalInfoSchema,
  type AddApplicationToPositionInput,
  type AddCandidatesToPositionInput,
  type CandidateNotifiedInput,
  type ImportPracticalInfoValueInput,
  type ApplicationStage,
  type TriageApplicationInput,
  type UpdatePracticalInfoInput,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  addApplicationToPosition,
  addCandidatesToPosition,
  importPracticalInfoValue,
  otherResponsibleNames,
  triageApplication,
  updateApplicationPracticalInfo,
} from "../services/applications";
import { setCandidateNotified } from "../services/candidate-notice";
import type { ActionResult } from "../utils/action-result";
import {
  invalidateApplicationProgress,
  invalidateCandidateCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

/** Triage: in selezione enters the first phase, scartato closes with a reason. */
export async function triageApplicationAction(
  input: TriageApplicationInput,
): Promise<ActionResult<{ stage: ApplicationStage }>> {
  return runAction("triageApplicationAction", async () => {
    const user = await requireUser();
    const payload = triageApplicationSchema.parse(input);

    const result = await triageApplication(toActor(user), payload);

    invalidateApplicationProgress({
      candidateId: result.candidateId,
      applicationPhaseId: result.applicationPhaseId ?? undefined,
    });

    return { stage: result.stage };
  });
}

/** "Aggiungi a un'altra posizione" from a stopped or scartato application. */
export async function addApplicationToPositionAction(
  input: AddApplicationToPositionInput,
): Promise<ActionResult<{ applicationId: string; responsibles: string[] }>> {
  return runAction("addApplicationToPositionAction", async () => {
    const user = await requireUser();
    if (user.actor === "interviewer") throw new UserError("Accesso non disponibile");
    const payload = addApplicationToPositionSchema.parse(input);

    const result = await addApplicationToPosition(toActor(user), payload);

    invalidateCandidateCache({ candidateId: result.candidateId });

    return {
      applicationId: result.applicationId,
      responsibles: await otherResponsibleNames(
        prisma,
        [result.positionId],
        user.id,
      ),
    };
  });
}

/** Associate existing candidates with a position: each starts in triage. */
export async function addCandidatesToPositionAction(
  input: AddCandidatesToPositionInput,
): Promise<
  ActionResult<{ created: number; skipped: number; responsibles: string[] }>
> {
  return runAction("addCandidatesToPositionAction", async () => {
    const user = await requireUser();
    if (user.actor === "interviewer") throw new UserError("Accesso non disponibile");
    const { positionId, candidateIds } =
      addCandidatesToPositionSchema.parse(input);

    const result = await prisma.$transaction(async (tx) => {
      await requireOpenPosition(tx, positionId);
      return addCandidatesToPosition(tx, { positionId, candidateIds });
    });

    // The skipped ones too: a page that offered them shows old data
    for (const candidateId of candidateIds) {
      invalidateCandidateCache({ candidateId });
    }

    return {
      created: result.created.length,
      skipped: result.skipped.length,
      responsibles:
        result.created.length > 0
          ? await otherResponsibleNames(prisma, [positionId], user.id)
          : [],
    };
  });
}

/** Marks the candidate of a closed application as told, or not told, the outcome. */
export async function setCandidateNotifiedAction(
  input: CandidateNotifiedInput,
): Promise<ActionResult> {
  return runAction("setCandidateNotifiedAction", async () => {
    const user = await requireUser();
    const { candidateId } = await setCandidateNotified(
      toActor(user),
      candidateNotifiedSchema.parse(input),
    );
    invalidateCandidateCache({ candidateId });
  });
}

/** Saves the practical information of the application. */
export async function updateApplicationPracticalInfoAction(
  input: UpdatePracticalInfoInput,
): Promise<ActionResult> {
  return runAction("updateApplicationPracticalInfoAction", async () => {
    const user = await requireUser();
    const payload = updatePracticalInfoSchema.parse(input);

    const result = await updateApplicationPracticalInfo(
      toActor(user),
      payload,
    );

    invalidateCandidateCache({ candidateId: result.candidateId });
  });
}

/** Copies one value of a sent feedback into the official practical information. */
export async function importPracticalInfoValueAction(
  input: ImportPracticalInfoValueInput,
): Promise<ActionResult> {
  return runAction("importPracticalInfoValueAction", async () => {
    const user = await requireUser();
    const payload = importPracticalInfoValueSchema.parse(input);

    const result = await importPracticalInfoValue(prisma, toActor(user), payload);

    invalidateCandidateCache({ candidateId: result.candidateId });
  });
}
