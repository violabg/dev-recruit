"use server";

import { requireUser } from "../auth-server";
import {
  saveSessionFeedbackSchema,
  type ApplicationPhaseStatus,
  type SaveSessionFeedbackInput,
} from "../schemas";
import { toActor } from "../services/actor";
import {
  saveFeedbackDraft,
  submitFeedback,
} from "../services/session-feedback";
import { transcribeAudio } from "../services/ai/transcription";
import type { ActionResult } from "../utils/action-result";
import { MAX_AUDIO_BYTES } from "../utils/audio";
import {
  invalidateApplicationPhaseCache,
  invalidateCandidateCache,
  invalidateSessionFeedbackCache,
} from "../utils/cache-utils";
import { runAction, UserError } from "./run-action";

/** Saves the interviewer's draft of the session feedback. */
export async function saveSessionFeedbackDraftAction(
  input: SaveSessionFeedbackInput,
): Promise<ActionResult<{ feedbackId: string }>> {
  return runAction("saveSessionFeedbackDraftAction", async () => {
    const user = await requireUser();
    const payload = saveSessionFeedbackSchema.parse(input);

    const result = await saveFeedbackDraft(toActor(user), payload);

    invalidateSessionFeedbackCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
    });

    return { feedbackId: result.feedbackId };
  });
}

/** Submits the interviewer's feedback; the phase may now await the decision. */
export async function submitSessionFeedbackAction(
  input: SaveSessionFeedbackInput,
): Promise<
  ActionResult<{ feedbackId: string; phaseStatus: ApplicationPhaseStatus }>
> {
  return runAction("submitSessionFeedbackAction", async () => {
    const user = await requireUser();
    const payload = saveSessionFeedbackSchema.parse(input);

    const result = await submitFeedback(toActor(user), payload);

    invalidateSessionFeedbackCache({
      sessionId: result.sessionId,
      applicationPhaseId: result.applicationPhaseId,
      applicationId: result.applicationId,
    });
    invalidateApplicationPhaseCache({
      applicationId: result.applicationId,
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationPhaseId: result.applicationPhaseId,
    });
    invalidateCandidateCache({
      candidateId: result.candidateId,
      positionId: result.positionId,
      applicationId: result.applicationId,
    });

    return {
      feedbackId: result.feedbackId,
      phaseStatus: result.phaseStatus,
    };
  });
}

/** Dictation of the interviewer's notes: the dashboard action, never public. */
export async function transcribeDictationAction(
  formData: FormData,
): Promise<ActionResult<{ text: string }>> {
  return runAction("transcribeDictationAction", async () => {
    await requireUser();

    const audio = formData.get("audio");
    if (!audio || !(audio instanceof Blob)) {
      throw new UserError("Nessun file audio fornito");
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      throw new UserError("La registrazione è troppo lunga");
    }

    const text = await transcribeAudio(
      new Uint8Array(await audio.arrayBuffer()),
    );

    return { text };
  });
}
