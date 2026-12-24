"use server";
import { requireUser } from "../auth-server";
import { db } from "@/lib/db";
import {
  phasePreparationFormSchema,
  type PhasePreparationFormData,
} from "../schemas";
import { assertOrganizer, assertPhasePreparer } from "../services/access";
import { toActor } from "../services/actor";
import { generatePhasePreparation } from "../services/ai/phase-preparation";
import {
  isEntraRef,
  resolveMicrosoftInterviewerRefs,
} from "../services/microsoft-directory";
import { savePhasePreparation } from "../services/phase-preparations";
import {
  invalidatePhasePreparationCache,
  invalidateUserCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

export async function savePhasePreparationAction(
  values: PhasePreparationFormData,
) {
  return runAction("savePhasePreparationAction", async () => {
    const user = await requireUser();
    const payload = phasePreparationFormSchema.parse(values);

    if (payload.interviewerIds.some(isEntraRef)) {
      const phase = await db.orm.public.PositionPhase.where({
        id: payload.positionPhaseId,
      })
        .select("positionId")
        .first();
      if (!phase) {
        throw new UserError("Fase non trovata");
      }

      await assertOrganizer(db, toActor(user), phase.positionId);
      const resolved = await resolveMicrosoftInterviewerRefs(
        db,
        payload.interviewerIds,
      );
      if (resolved.provisionedAny) {
        invalidateUserCache();
      }
      payload.interviewerIds = resolved.ids;
    }

    const result = await savePhasePreparation(toActor(user), payload);

    invalidatePhasePreparationCache(result.positionId, payload.positionPhaseId);

    return { version: result.version, interviewerIds: payload.interviewerIds };
  });
}

/**
 * AI proposal of the checklist and questions from the position description.
 * Read-only: the person edits and saves the proposal.
 */
export async function generatePhasePreparationAction(positionPhaseId: string) {
  return runAction("generatePhasePreparationAction", async () => {
    const user = await requireUser();
    await assertPhasePreparer(db, toActor(user), positionPhaseId);

    const phase = await db.orm.public.PositionPhase.where({
      id: positionPhaseId,
    })
      .select("positionId", "type")
      .include("position", (p) =>
        p.select("title", "description", "engagementType"),
      )
      .first();

    if (!phase) {
      throw new UserError("Fase non trovata");
    }

    const proposal = await generatePhasePreparation({
      title: phase.position.title,
      description: phase.position.description ?? "",
      engagementType: phase.position.engagementType,
      phaseType: phase.type,
    });

    return { items: proposal.items };
  });
}
