"use server";

import { requireUser } from "../auth-server";
import {
  advanceApplicationPhaseSchema,
  stopApplicationSchema,
  type AdvanceApplicationPhaseInput,
  type ApplicationStage,
  type StopApplicationInput,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  advanceApplicationPhase,
  stopApplication,
} from "../services/application-phases";
import type { ActionResult } from "../utils/action-result";
import {
  invalidateApplicationProgress,
  invalidateExerciseAttemptCache,
  invalidateSessionCache,
} from "../utils/cache-utils";
import { runAction } from "./run-action";

/** Avanti: only with every feedback of the session submitted. */
export async function advanceApplicationPhaseAction(
  input: AdvanceApplicationPhaseInput,
): Promise<
  ActionResult<{
    stage: ApplicationStage;
    nextApplicationPhaseId: string | null;
  }>
> {
  return runAction("advanceApplicationPhaseAction", async () => {
    const user = await requireUser();
    const payload = advanceApplicationPhaseSchema.parse(input);

    const result = await advanceApplicationPhase(toActor(user), payload);

    invalidateApplicationProgress({
      ...result,
      phaseIds: result.nextApplicationPhaseId
        ? [result.applicationPhaseId, result.nextApplicationPhaseId]
        : [result.applicationPhaseId],
    });

    return {
      stage: result.stage,
      nextApplicationPhaseId: result.nextApplicationPhaseId,
    };
  });
}

/** Stop: closes the application as rejected with a reason. */
export async function stopApplicationAction(
  input: StopApplicationInput,
): Promise<ActionResult> {
  return runAction("stopApplicationAction", async () => {
    const user = await requireUser();
    const payload = stopApplicationSchema.parse(input);

    const result = await stopApplication(toActor(user), payload);

    invalidateApplicationProgress({
      ...result,
      applicationPhaseId: result.applicationPhaseId ?? undefined,
    });

    if (result.applicationPhaseId) {
      invalidateSessionCache({
        applicationPhaseId: result.applicationPhaseId,
        applicationId: result.applicationId,
        candidateId: result.candidateId,
        positionId: result.positionId,
      });
    }

    invalidateExerciseAttemptCache();
  });
}
