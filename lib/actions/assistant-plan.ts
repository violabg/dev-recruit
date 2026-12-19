"use server";

import { requireUser } from "@/lib/auth-server";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById } from "@/lib/data/positions";
import { getSessionPreparationFor } from "@/lib/data/sessions";
import prisma from "@/lib/prisma";
import { routes } from "@/lib/routes";
import {
  executeAssistantPlanStepSchema,
  resolvePlanReference,
  type AssistantStepExecutionResult,
  type ExecuteAssistantPlanStepInput,
} from "@/lib/schemas/assistant-plan";
import { toActor } from "@/lib/services/actor";
import {
  addCandidatesToPosition,
  triageApplication,
  updateApplicationPracticalInfo,
} from "@/lib/services/applications";
import {
  createCandidate,
  requireOpenPosition,
  updateCandidate,
} from "@/lib/services/candidates";
import { savePhasePreparation } from "@/lib/services/phase-preparations";
import {
  addPositionPhase,
  updatePositionPhase,
} from "@/lib/services/position-phases";
import {
  createPosition,
  updatePosition,
  updatePositionStatus,
} from "@/lib/services/positions";
import { createPreset } from "@/lib/services/presets";
import { createReferenceData } from "@/lib/services/reference-data";
import {
  rescheduleSession,
  saveSessionQuestions,
  scheduleSession,
} from "@/lib/services/sessions";
import { viewerOf } from "@/lib/services/visibility";
import type { ActionResult } from "@/lib/utils/action-result";
import {
  invalidateApplicationPhaseCache,
  invalidateCandidateCache,
  invalidatePhasePreparationCache,
  invalidatePositionCache,
  invalidatePositionPhaseCache,
  invalidatePresetCache,
  invalidateReferenceDataCache,
  invalidateSessionChange,
} from "@/lib/utils/cache-utils";
import { runAction, UserError } from "./run-action";

function resolveOrThrow(
  refOrId: string,
  priorOutputs: ExecuteAssistantPlanStepInput["priorOutputs"],
): string {
  const resolved = resolvePlanReference(refOrId, priorOutputs);
  if (!resolved.ok) {
    throw new UserError(resolved.error);
  }
  return resolved.value;
}

function normalizeTextKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Executes one approved step of an assistant workflow plan.
 *
 * Delegates every write to the existing domain services with `toActor(user)`
 * and runs the matching cache invalidation helper so downstream steps and
 * visible pages observe the updated state immediately.
 */
export async function executeAssistantPlanStepAction(
  input: ExecuteAssistantPlanStepInput,
): Promise<ActionResult<AssistantStepExecutionResult>> {
  return runAction("executeAssistantPlanStepAction", async () => {
    const user = await requireUser();
    const { step, priorOutputs } = executeAssistantPlanStepSchema.parse(input);
    const actor = toActor(user);

    switch (step.action) {
      case "create_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const {
          title,
          description,
          engagementType,
          pathTemplateId,
          ownerId,
          experienceLevel,
          skills,
          softSkills,
          contractType,
        } = step.params;

        const { positionId } = await createPosition(actor, {
          title,
          description,
          engagementType,
          pathTemplateId,
          ownerId,
        });

        const hasExtendedDetails =
          experienceLevel !== undefined ||
          (skills !== undefined && skills.length > 0) ||
          (softSkills !== undefined && softSkills.length > 0) ||
          contractType !== undefined;

        if (hasExtendedDetails) {
          await updatePosition(actor, positionId, {
            title,
            description,
            ownerId: ownerId ?? user.id,
            engagementType,
            experienceLevel,
            skills,
            softSkills,
            contractType,
          });
        }

        invalidatePositionCache(positionId);
        invalidatePositionPhaseCache(positionId);

        const phases = await getPositionPhases(positionId);

        return {
          stepId: step.id,
          summary:
            phases.length > 0
              ? `Posizione «${title}» creata in bozza (${phases.length} ${phases.length === 1 ? "fase" : "fasi"}).`
              : `Posizione «${title}» creata in bozza.`,
          path: routes.position(positionId, "percorso"),
          data: {
            positionId,
            phases: phases.map((phase) => ({
              positionPhaseId: phase.id,
              name: phase.name,
              type: phase.type,
              order: phase.order,
            })),
          },
        };
      }

      case "update_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        const current = await getPositionById(positionId);
        if (!current) {
          throw new UserError("Posizione non trovata");
        }

        await updatePosition(actor, positionId, {
          title: step.params.title ?? current.title,
          description: step.params.description ?? current.description ?? "",
          ownerId: step.params.ownerId ?? current.ownerId,
          engagementType: step.params.engagementType ?? current.engagementType,
          experienceLevel:
            step.params.experienceLevel ?? current.experienceLevel ?? undefined,
          skills: step.params.skills ?? current.skills,
          softSkills: step.params.softSkills ?? current.softSkills,
          contractType:
            step.params.contractType ?? current.contractType ?? undefined,
        });
        invalidatePositionCache(positionId);

        return {
          stepId: step.id,
          summary: `Posizione «${step.params.title ?? current.title}» aggiornata.`,
          path: routes.position(positionId),
          data: { positionId },
        };
      }

      case "publish_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        await updatePositionStatus(actor, positionId, "open");
        invalidatePositionCache(positionId);

        return {
          stepId: step.id,
          summary: "Posizione pubblicata (aperta).",
          path: routes.position(positionId),
          data: { positionId },
        };
      }

      case "close_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        await updatePositionStatus(actor, positionId, "closed");
        invalidatePositionCache(positionId);

        return {
          stepId: step.id,
          summary: "Posizione chiusa.",
          path: routes.position(positionId),
          data: { positionId },
        };
      }

      case "reopen_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        await updatePositionStatus(actor, positionId, "open");
        invalidatePositionCache(positionId);

        return {
          stepId: step.id,
          summary: "Posizione riaperta.",
          path: routes.position(positionId),
          data: { positionId },
        };
      }

      case "add_position_phase": {
        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        const { phaseId } = await addPositionPhase(actor, positionId, {
          name: step.params.name,
          type: step.params.type,
        });
        invalidatePositionPhaseCache(positionId, phaseId);

        return {
          stepId: step.id,
          summary: `Fase «${step.params.name}» aggiunta al percorso.`,
          path: routes.positionPhase(positionId, phaseId),
          data: { positionId, positionPhaseId: phaseId },
        };
      }

      case "update_position_phase": {
        const positionPhaseId = resolveOrThrow(
          step.params.positionPhaseId,
          priorOutputs,
        );
        const { positionId } = await updatePositionPhase(
          actor,
          positionPhaseId,
          {
            name: step.params.name,
            type: step.params.type,
          },
        );
        invalidatePositionPhaseCache(positionId, positionPhaseId);

        return {
          stepId: step.id,
          summary: `Fase aggiornata in «${step.params.name}».`,
          path: routes.positionPhase(positionId, positionPhaseId),
          data: { positionId, positionPhaseId },
        };
      }

      case "prepare_phase": {
        const positionPhaseId = resolveOrThrow(
          step.params.positionPhaseId,
          priorOutputs,
        );
        const existing = await getPhasePreparation(positionPhaseId);
        if (!existing) {
          throw new UserError("Fase non trovata");
        }

        const mergedItems: {
          kind: "checklist" | "question";
          text: string;
          origin: "manual" | "position";
        }[] = existing.items.map((item) => ({
          kind: item.kind,
          text: item.text,
          origin: item.origin,
        }));

        const seenChecklist = new Set(
          mergedItems
            .filter((item) => item.kind === "checklist")
            .map((item) => normalizeTextKey(item.text)),
        );
        for (const text of step.params.addChecklistItems ?? []) {
          const key = normalizeTextKey(text);
          if (!seenChecklist.has(key) && mergedItems.length < 100) {
            seenChecklist.add(key);
            mergedItems.push({ kind: "checklist", text, origin: "manual" });
          }
        }

        const seenQuestions = new Set(
          mergedItems
            .filter((item) => item.kind === "question")
            .map((item) => normalizeTextKey(item.text)),
        );
        for (const text of step.params.addQuestions ?? []) {
          const key = normalizeTextKey(text);
          if (!seenQuestions.has(key) && mergedItems.length < 100) {
            seenQuestions.add(key);
            mergedItems.push({ kind: "question", text, origin: "manual" });
          }
        }

        const interviewerIds = Array.from(
          new Set([
            ...existing.interviewers.map((person) => person.userId),
            ...(step.params.addInterviewerIds ?? []),
          ]),
        );

        if (interviewerIds.length > 10) {
          throw new UserError(
            "Una fase può avere al massimo 10 intervistatori predefiniti",
          );
        }

        const result = await savePhasePreparation(actor, {
          positionPhaseId,
          version: existing.version,
          items: mergedItems,
          interviewerIds,
        });
        invalidatePhasePreparationCache(result.positionId, positionPhaseId);

        const parts: string[] = [];
        const addedInterviewers =
          interviewerIds.length - existing.interviewers.length;
        const addedItems = mergedItems.length - existing.items.length;
        if (addedInterviewers > 0) {
          parts.push(
            `${addedInterviewers} ${addedInterviewers === 1 ? "intervistatore aggiunto" : "intervistatori aggiunti"}`,
          );
        }
        if (addedItems > 0) {
          parts.push(
            `${addedItems} ${addedItems === 1 ? "voce aggiunta" : "voci aggiunte"}`,
          );
        }

        return {
          stepId: step.id,
          summary:
            parts.length > 0
              ? `Fase «${existing.phaseName}» aggiornata: ${parts.join(", ")}.`
              : `Fase «${existing.phaseName}» già aggiornata.`,
          path: routes.positionPhase(result.positionId, positionPhaseId),
          data: {
            positionId: result.positionId,
            positionPhaseId,
          },
        };
      }

      case "create_candidate": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionIds = step.params.positionIds.map((ref) =>
          resolveOrThrow(ref, priorOutputs),
        );
        const created = await createCandidate(
          actor,
          {
            firstName: step.params.firstName,
            lastName: step.params.lastName,
            email: step.params.email,
            dateOfBirth: step.params.dateOfBirth
              ? new Date(step.params.dateOfBirth)
              : undefined,
            positionIds,
          },
          null,
        );

        const applications = await prisma.application.findMany({
          where: {
            candidateId: created.candidateId,
            positionId: { in: positionIds },
          },
          select: { id: true, positionId: true },
        });

        for (const positionId of created.positionIds) {
          invalidateCandidateCache({
            candidateId: created.candidateId,
            positionId,
          });
        }

        return {
          stepId: step.id,
          summary: `Candidato ${step.params.firstName} ${step.params.lastName} creato e associato a ${created.positionIds.length} ${created.positionIds.length === 1 ? "posizione" : "posizioni"}.`,
          path:
            applications.length === 1
              ? routes.application(applications[0].id)
              : routes.candidate(created.candidateId),
          data: {
            candidateId: created.candidateId,
            applicationId:
              applications.length === 1 ? applications[0].id : undefined,
            createdApplications: applications.map((app) => ({
              candidateId: created.candidateId,
              applicationId: app.id,
            })),
          },
        };
      }

      case "update_candidate": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const candidateId = resolveOrThrow(
          step.params.candidateId,
          priorOutputs,
        );
        const change = await updateCandidate(
          candidateId,
          {
            firstName: step.params.firstName,
            lastName: step.params.lastName,
            email: step.params.email,
            dateOfBirth:
              step.params.dateOfBirth === undefined
                ? undefined
                : step.params.dateOfBirth === null
                  ? null
                  : new Date(step.params.dateOfBirth),
            doNotContact: step.params.doNotContact,
            doNotContactNote: step.params.doNotContactNote,
          },
          null,
        );

        for (const positionId of change.positionIds) {
          invalidateCandidateCache({ candidateId, positionId });
        }
        if (change.positionIds.length === 0) {
          invalidateCandidateCache({ candidateId });
        }

        return {
          stepId: step.id,
          summary: "Scheda candidato aggiornata.",
          path: routes.candidate(candidateId),
          data: { candidateId },
        };
      }

      case "add_candidates_to_position": {
        if (user.actor === "interviewer") {
          throw new UserError("Accesso non disponibile");
        }

        const positionId = resolveOrThrow(step.params.positionId, priorOutputs);
        const candidateIds = step.params.candidateIds.map((ref) =>
          resolveOrThrow(ref, priorOutputs),
        );
        const result = await prisma.$transaction(async (tx) => {
          await requireOpenPosition(tx, positionId);
          return addCandidatesToPosition(tx, {
            positionId,
            candidateIds,
          });
        });

        for (const created of result.created) {
          invalidateCandidateCache({
            candidateId: created.candidateId,
            positionId,
            applicationId: created.applicationId,
          });
        }

        const createdCount = result.created.length;
        const skippedCount = result.skipped.length;
        const summary =
          createdCount > 0 && skippedCount > 0
            ? `${createdCount} ${createdCount === 1 ? "candidato associato" : "candidati associati"} (${skippedCount} già presenti).`
            : createdCount > 0
              ? `${createdCount} ${createdCount === 1 ? "candidato associato" : "candidati associati"} alla posizione.`
              : "Candidati già associati alla posizione.";

        return {
          stepId: step.id,
          summary,
          path:
            result.created.length === 1
              ? routes.application(result.created[0].applicationId)
              : routes.position(positionId),
          data: {
            positionId,
            applicationId:
              result.created.length === 1
                ? result.created[0].applicationId
                : undefined,
            createdApplications: result.created.map((row) => ({
              candidateId: row.candidateId,
              applicationId: row.applicationId,
            })),
          },
        };
      }

      case "advance_triage": {
        const applicationId = resolveOrThrow(
          step.params.applicationId,
          priorOutputs,
        );
        const result = await triageApplication(actor, {
          applicationId,
          outcome: "in_selection",
          note: step.params.note,
        });

        invalidateCandidateCache({
          candidateId: result.candidateId,
          positionId: result.positionId,
          applicationId: result.applicationId,
        });

        if (result.applicationPhaseId) {
          invalidateApplicationPhaseCache({
            applicationId: result.applicationId,
            candidateId: result.candidateId,
            positionId: result.positionId,
            applicationPhaseId: result.applicationPhaseId,
          });
        }

        return {
          stepId: step.id,
          summary: "Candidatura passata in selezione (prima fase aperta).",
          path: routes.application(result.applicationId),
          data: {
            applicationId: result.applicationId,
            positionId: result.positionId,
            applicationPhaseId: result.applicationPhaseId ?? undefined,
          },
        };
      }

      case "update_practical_info": {
        const applicationId = resolveOrThrow(
          step.params.applicationId,
          priorOutputs,
        );
        const ref = await updateApplicationPracticalInfo(actor, {
          applicationId,
          practicalInfo: step.params.practicalInfo,
        });

        invalidateCandidateCache({
          candidateId: ref.candidateId,
          positionId: ref.positionId,
          applicationId: ref.applicationId,
        });

        return {
          stepId: step.id,
          summary: "Informazioni pratiche della candidatura aggiornate.",
          path: routes.application(ref.applicationId),
          data: {
            applicationId: ref.applicationId,
            positionId: ref.positionId,
          },
        };
      }

      case "schedule_session": {
        const applicationPhaseId = resolveOrThrow(
          step.params.applicationPhaseId,
          priorOutputs,
        );
        const result = await scheduleSession(actor, {
          applicationPhaseId,
          scheduledAt: step.params.scheduledAt,
          durationMinutes: step.params.durationMinutes,
          interviewerIds: step.params.interviewerIds,
          meetingUrl: step.params.meetingUrl,
        });

        invalidateSessionChange(result);

        return {
          stepId: step.id,
          summary: "Sessione pianificata.",
          path: routes.session(result.sessionId),
          data: {
            sessionId: result.sessionId,
            applicationId: result.applicationId,
            positionId: result.positionId,
            applicationPhaseId: result.applicationPhaseId,
          },
        };
      }

      case "reschedule_session": {
        const sessionId = resolveOrThrow(step.params.sessionId, priorOutputs);
        const result = await rescheduleSession(actor, {
          sessionId,
          scheduledAt: step.params.scheduledAt,
          durationMinutes: step.params.durationMinutes,
          interviewerIds: step.params.interviewerIds,
          meetingUrl: step.params.meetingUrl,
        });

        invalidateSessionChange(result);

        return {
          stepId: step.id,
          summary: "Sessione ripianificata.",
          path: routes.session(result.sessionId),
          data: {
            sessionId: result.sessionId,
            applicationId: result.applicationId,
            positionId: result.positionId,
            applicationPhaseId: result.applicationPhaseId,
          },
        };
      }

      case "save_session_questions": {
        const sessionId = resolveOrThrow(step.params.sessionId, priorOutputs);
        let mergedQuestions = step.params.questions.map((question) => ({
          text: question.text,
          origin: question.origin,
          sourceRef: question.sourceRef,
        }));

        if (step.params.mode === "append") {
          const existing = await getSessionPreparationFor(
            sessionId,
            viewerOf(user),
          );
          if (existing) {
            const base = existing.personalizedQuestions.map((question) => ({
              text: question.text,
              origin: question.origin as "cv" | "resume_gap" | "manual",
              sourceRef: question.sourceRef ?? undefined,
            }));
            const seen = new Set(base.map((q) => normalizeTextKey(q.text)));
            for (const next of mergedQuestions) {
              const key = normalizeTextKey(next.text);
              if (!seen.has(key)) {
                seen.add(key);
                base.push(next);
              }
            }
            if (base.length > 15) {
              throw new UserError(
                "Al massimo 15 domande personalizzate per sessione",
              );
            }
            mergedQuestions = base;
          }
        }

        const result = await saveSessionQuestions(actor, {
          sessionId,
          questions: mergedQuestions,
        });

        invalidateSessionChange(result);

        return {
          stepId: step.id,
          summary: `Salvate ${mergedQuestions.length} ${mergedQuestions.length === 1 ? "domanda personalizzata" : "domande personalizzate"} nella sessione.`,
          path: routes.session(sessionId),
          data: {
            sessionId,
            applicationId: result.applicationId,
            positionId: result.positionId,
          },
        };
      }

      case "create_preset": {
        const preset = await createPreset(actor, {
          name: step.params.name,
          label: step.params.label,
          description: step.params.description,
          icon: step.params.icon,
          questionType: step.params.questionType,
          instructions: step.params.instructions,
          focusAreas: step.params.focusAreas,
          distractorComplexity: step.params.distractorComplexity,
          expectedResponseLength: step.params.expectedResponseLength,
          evaluationCriteria: step.params.evaluationCriteria,
          language: step.params.language,
          bugType: step.params.bugType,
          codeComplexity: step.params.codeComplexity,
          includeComments: step.params.includeComments,
          tags: step.params.tags,
          difficulty: step.params.difficulty,
        });
        invalidatePresetCache(preset.id);

        return {
          stepId: step.id,
          summary: `Preset «${step.params.label}» creato.`,
          path: routes.preset(preset.id),
          data: { presetId: preset.id },
        };
      }

      case "create_reference_data": {
        const result = await createReferenceData(
          actor,
          {
            category: step.params.category,
            label: step.params.label,
            isActive: true,
            order: 0,
          },
          step.params.confirmed,
        );

        if (result.unconfirmed) {
          throw new UserError(
            `Esiste già una voce simile («${result.unconfirmed.label}»). Conferma esplicitamente se vuoi aggiungerla comunque.`,
          );
        }

        invalidateReferenceDataCache(result.category);

        return {
          stepId: step.id,
          summary: `Voce «${step.params.label}» aggiunta ai dati di riferimento.`,
          path: "/dashboard/settings/reference-data",
          data: {},
        };
      }
    }
  });
}
